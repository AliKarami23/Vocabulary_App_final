import { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Ear,
  Grid2X2,
  HelpCircle,
  Keyboard,
  Layers,
  Mic,
  Repeat,
  Shuffle,
  Sparkles,
  TextCursorInput,
  Volume2,
  XCircle,
} from 'lucide-react';
import { t } from '../core/i18n';
import {
  buildMatchingPairs,
  buildQuizQuestions,
  calculateSessionXP,
  checkTextAnswer,
} from '../core/quizEngine';
import type {
  AppSettings,
  LearningModeId,
  LearningSessionSummary,
  ReviewGrade,
  VocabularyCollection,
  VocabularyEntry,
} from '../core/types';
import { playFeedbackTone, speakEnglishWord } from '../services/audioService';
import { Flashcard3D } from './Flashcard3D';

interface LearnHubProps {
  words: VocabularyEntry[];
  collections: VocabularyCollection[];
  settings: AppSettings;
  streakDays: number;
  initialCollectionId?: string;
  initialMode?: LearningModeId;
  autoLaunchMode?: LearningModeId | null;
  onClearAutoLaunch?: () => void;
  onGradeWord: (word: VocabularyEntry, grade: ReviewGrade, responseTimeMs: number, mode: LearningModeId) => void;
  onCompleteSession: (summary: LearningSessionSummary) => void;
  onToggleFavorite: (wordId: string) => void;
  onOpenDetail: (word: VocabularyEntry) => void;
}

const MODES: Array<{
  id: LearningModeId;
  titleEn: string;
  titleFa: string;
  descEn: string;
  descFa: string;
  icon: typeof BookOpen;
}> = [
  {
    id: 'classic_flashcard',
    titleEn: 'Classic Flashcards',
    titleFa: 'فلش‌کارت کلاسیک',
    descEn: '3D flip from English to Persian meaning & examples',
    descFa: 'چرخش سه‌بعدی از انگلیسی به معنی فارسی و مثال',
    icon: Layers,
  },
  {
    id: 'reverse_flashcard',
    titleEn: 'Reverse Flashcards',
    titleFa: 'فلش‌کارت معکوس',
    descEn: 'Recall the English word from its Persian meaning',
    descFa: 'یادآوری واژه انگلیسی از روی معنی فارسی',
    icon: Repeat,
  },
  {
    id: 'multiple_choice',
    titleEn: 'Multiple Choice',
    titleFa: 'آزمون چهارگزینه‌ای',
    descEn: 'Pick the accurate Persian meaning among four choices',
    descFa: 'انتخاب معنی دقیق فارسی از میان چهار گزینه',
    icon: CheckCircle2,
  },
  {
    id: 'definition_quiz',
    titleEn: 'English Definition Quiz',
    titleFa: 'حدس کلمه از تعریف انگلیسی',
    descEn: 'Match English definitions to the exact target word',
    descFa: 'پیدا کردن واژه صحیح بر اساس تعریف انگلیسی',
    icon: HelpCircle,
  },
  {
    id: 'fill_blank',
    titleEn: 'Fill in the Blank',
    titleFa: 'تکمیل جمله',
    descEn: 'Complete real context sentences with the missing word',
    descFa: 'پر کردن جای خالی در جملات واقعی با واژه مناسب',
    icon: TextCursorInput,
  },
  {
    id: 'listening_quiz',
    titleEn: 'Listening Quiz',
    titleFa: 'آزمون شنیداری',
    descEn: 'Listen to spoken pronunciation and select the meaning',
    descFa: 'شنیدن تلفظ انگلیسی و انتخاب معنی صحیح',
    icon: Ear,
  },
  {
    id: 'pronunciation_practice',
    titleEn: 'Pronunciation Practice',
    titleFa: 'تمرین تلفظ آمریکایی',
    descEn: 'Listen closely in American English (US) and practice speaking aloud',
    descFa: 'شنیدن تلفظ استاندارد آمریکایی و تمرین گفتاری با کنترل سرعت',
    icon: Mic,
  },
  {
    id: 'spelling_practice',
    titleEn: 'Spelling Practice',
    titleFa: 'تمرین املا و نوشتار',
    descEn: 'Type the exact English spelling from Persian cues',
    descFa: 'تایپ املای صحیح انگلیسی از روی معنی فارسی',
    icon: Keyboard,
  },
  {
    id: 'matching_game',
    titleEn: 'Matching Game',
    titleFa: 'بازی تطبیق واژگان',
    descEn: 'Pair English words with their Persian translations',
    descFa: 'وصل کردن جفت‌های واژه انگلیسی و ترجمه فارسی',
    icon: Grid2X2,
  },
  {
    id: 'mixed_review',
    titleEn: 'Mixed Review',
    titleFa: 'مرور ترکیبی هوشمند',
    descEn: 'Adaptive blend of multiple choice, fill-blank, listening & spelling',
    descFa: 'ترکیب هوشمند تست، جای خالی، شنیداری و املا',
    icon: Shuffle,
  },
];

export function LearnHub({
  words,
  collections,
  settings,
  streakDays,
  initialCollectionId = 'ALL',
  autoLaunchMode = null,
  onClearAutoLaunch,
  onGradeWord,
  onCompleteSession,
  onToggleFavorite,
  onOpenDetail,
}: LearnHubProps) {
  const lang = settings.interfaceLanguage;
  const [selectedCollection, setSelectedCollection] = useState<string>(initialCollectionId);
  const [activeMode, setActiveMode] = useState<LearningModeId | null>(autoLaunchMode);

  // Quiz state
  const [quizIndex, setQuizIndex] = useState(0);
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [typedInput, setTypedInput] = useState('');
  const [quizChecked, setQuizChecked] = useState(false);
  const [quizCorrect, setQuizCorrect] = useState(0);
  const [quizDone, setQuizDone] = useState(false);
  const [sessionStartMs, setSessionStartMs] = useState(() => Date.now());
  const [spokenConfirmations, setSpokenConfirmations] = useState(0);

  // Matching game state
  const [selectedLeftId, setSelectedLeftId] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<string[]>([]);
  const [matchErrorId, setMatchErrorId] = useState<string | null>(null);

  const deckWords = useMemo(() => {
    const active = words.filter((w) => w.learningStatus !== 'SUSPENDED');
    const unstudied = active.filter((w) => w.learningStatus === 'NEW');
    const pool = unstudied.length > 0 ? unstudied : active;
    return pool.slice(0, Math.max(5, Math.min(20, settings.dailyNewWordGoal)));
  }, [words, settings.dailyNewWordGoal]);

  const deckTitle = lang === 'fa' ? 'گنجینه کامل انگلیسی آمریکایی' : 'American English Lexicon';

  const quizQuestions = useMemo(() => {
    if (!activeMode || activeMode === 'classic_flashcard' || activeMode === 'reverse_flashcard' || activeMode === 'matching_game') {
      return [];
    }
    return buildQuizQuestions(deckWords.slice(0, 8), words, activeMode);
  }, [activeMode, deckWords, words]);

  const matchingPairs = useMemo(() => buildMatchingPairs(deckWords, 5), [deckWords]);
  const shuffledRightPairs = useMemo(
    () => [...matchingPairs].sort((a, b) => a.persianMeaning.localeCompare(b.persianMeaning)),
    [matchingPairs]
  );

  const launchMode = (mode: LearningModeId) => {
    setActiveMode(mode);
    setQuizIndex(0);
    setSelectedChoice(null);
    setTypedInput('');
    setQuizChecked(false);
    setQuizCorrect(0);
    setQuizDone(false);
    setSpokenConfirmations(0);
    setSelectedLeftId(null);
    setMatchedIds([]);
    setMatchErrorId(null);
    setSessionStartMs(Date.now());
  };

  const closeRunner = () => {
    setActiveMode(null);
    onClearAutoLaunch?.();
  };

  if (activeMode === 'classic_flashcard' || activeMode === 'reverse_flashcard') {
    return (
      <Flashcard3D
        words={deckWords}
        deckTitle={deckTitle}
        streakDays={streakDays}
        reverseMode={activeMode === 'reverse_flashcard'}
        settings={settings}
        onGradeWord={(w, grade, ms) => onGradeWord(w, grade, ms, activeMode)}
        onToggleFavorite={onToggleFavorite}
        onOpenDetail={onOpenDetail}
        onClose={closeRunner}
      />
    );
  }

  // Matching Game Runner
  if (activeMode === 'matching_game') {
    const allMatched = matchingPairs.length > 0 && matchedIds.length === matchingPairs.length;

    const handleRightSelect = (rightWordId: string) => {
      if (!selectedLeftId || matchedIds.includes(rightWordId)) return;
      if (selectedLeftId === rightWordId) {
        playFeedbackTone('success', settings.soundEffectsEnabled);
        const nextMatched = [...matchedIds, rightWordId];
        setMatchedIds(nextMatched);
        setSelectedLeftId(null);
        const matchedWord = words.find((w) => w.id === rightWordId);
        if (matchedWord) {
          onGradeWord(matchedWord, 'good', 2000, 'matching_game');
        }
        if (nextMatched.length === matchingPairs.length) {
          onCompleteSession({
            id: `sess_${Date.now()}`,
            mode: 'matching_game',
            collectionId: selectedCollection,
            totalItems: matchingPairs.length,
            correctCount: matchingPairs.length,
            xpEarned: calculateSessionXP(matchingPairs.length, matchingPairs.length, 'matching_game'),
            durationSec: Math.max(5, Math.round((Date.now() - sessionStartMs) / 1000)),
            completedAt: new Date().toISOString(),
          });
        }
      } else {
        playFeedbackTone('error', settings.soundEffectsEnabled);
        setMatchErrorId(rightWordId);
        setTimeout(() => setMatchErrorId(null), 500);
      }
    };

    return (
      <div className="max-w-2xl mx-auto space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            {lang === 'fa' ? 'بازی تطبیق واژگان' : 'Matching Game'}
          </h2>
          <button
            type="button"
            onClick={closeRunner}
            className="min-h-[40px] px-4 rounded-xl bg-slate-200 dark:bg-white/[0.08] text-xs font-semibold text-slate-800 dark:text-white"
          >
            {lang === 'fa' ? 'خروج' : 'Exit'}
          </button>
        </div>

        {allMatched ? (
          <div className="glass-surface rounded-3xl p-8 text-center space-y-4">
            <Sparkles className="w-10 h-10 text-emerald-400 mx-auto" />
            <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              {t(lang, 'sessionComplete')}
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-300">
              {lang === 'fa'
                ? 'تمامی جفت‌ها با موفقیت تطبیق داده شدند و در تاریخچه مرور ثبت گردیدند.'
                : 'All vocabulary pairs matched and recorded to your spaced repetition history.'}
            </p>
            <button
              type="button"
              onClick={closeRunner}
              className="min-h-[46px] px-6 rounded-2xl bg-gradient-to-r from-[#5A6AF8] to-[#805AF9] text-white font-semibold"
            >
              {lang === 'fa' ? 'بازگشت به بخش یادگیری' : 'Back to Learn Hub'}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2.5">
              {matchingPairs.map((item) => {
                const done = matchedIds.includes(item.wordId);
                const selected = selectedLeftId === item.wordId;
                return (
                  <button
                    key={item.wordId}
                    type="button"
                    disabled={done}
                    onClick={() => setSelectedLeftId(item.wordId)}
                    dir="ltr"
                    className={`w-full min-h-[54px] px-4 py-2 rounded-2xl font-display font-semibold text-sm text-start border transition-all ${
                      done
                        ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-500 opacity-60'
                        : selected
                        ? 'bg-sky-500/20 border-sky-400 text-sky-600 dark:text-sky-200'
                        : 'glass-surface text-slate-900 dark:text-white hover:border-sky-400/40'
                    }`}
                  >
                    {item.englishWord}
                  </button>
                );
              })}
            </div>

            <div className="space-y-2.5">
              {shuffledRightPairs.map((item) => {
                const done = matchedIds.includes(item.wordId);
                const hasError = matchErrorId === item.wordId;
                return (
                  <button
                    key={item.wordId}
                    type="button"
                    disabled={done}
                    onClick={() => handleRightSelect(item.wordId)}
                    dir="rtl"
                    className={`w-full min-h-[54px] px-4 py-2 rounded-2xl font-persian font-medium text-xs sm:text-sm text-start border transition-all ${
                      done
                        ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-500 opacity-60'
                        : hasError
                        ? 'bg-rose-500/20 border-rose-400 text-rose-400'
                        : 'glass-surface text-slate-900 dark:text-white hover:border-indigo-400/40'
                    }`}
                  >
                    {item.persianMeaning}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  // Interactive Quiz / Pronunciation / Spelling Runner
  if (activeMode && quizQuestions.length > 0) {
    if (quizDone) {
      const acc = Math.round((quizCorrect / quizQuestions.length) * 100);
      return (
        <div className="glass-surface rounded-3xl p-8 max-w-lg mx-auto text-center space-y-5">
          <Sparkles className="w-10 h-10 text-emerald-400 mx-auto" />
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {t(lang, 'sessionComplete')}
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <div className="p-4 rounded-2xl bg-slate-100 dark:bg-white/[0.05]">
              <div className="text-xs text-slate-500 dark:text-slate-400">{t(lang, 'accuracy')}</div>
              <div className="font-display text-2xl font-bold text-emerald-500 tabular-nums mt-1">
                {acc}%
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-slate-100 dark:bg-white/[0.05]">
              <div className="text-xs text-slate-500 dark:text-slate-400">{t(lang, 'xp')}</div>
              <div className="font-display text-2xl font-bold text-amber-400 tabular-nums mt-1">
                +{calculateSessionXP(quizCorrect, quizQuestions.length, activeMode)}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={closeRunner}
            className="w-full min-h-[48px] rounded-2xl bg-gradient-to-r from-[#5A6AF8] to-[#805AF9] text-white font-semibold"
          >
            {lang === 'fa' ? 'بازگشت به یادگیری' : 'Back to Learn'}
          </button>
        </div>
      );
    }

    const q = quizQuestions[quizIndex];
    const isSpelling = q.mode === 'spelling_practice';
    const isPronunciation = q.mode === 'pronunciation_practice';
    const isListening = q.mode === 'listening_quiz';

    const submitOption = (option: string) => {
      if (quizChecked) return;
      setSelectedChoice(option);
      setQuizChecked(true);
      const ok = option === q.correctAnswer;
      playFeedbackTone(ok ? 'success' : 'error', settings.soundEffectsEnabled);
      if (ok) setQuizCorrect((c) => c + 1);
      onGradeWord(q.word, ok ? 'good' : 'again', 2500, activeMode);
    };

    const submitSpelling = () => {
      if (quizChecked || !typedInput.trim()) return;
      setQuizChecked(true);
      const ok = checkTextAnswer(typedInput, q.correctAnswer);
      playFeedbackTone(ok ? 'success' : 'error', settings.soundEffectsEnabled);
      if (ok) setQuizCorrect((c) => c + 1);
      onGradeWord(q.word, ok ? 'easy' : 'again', 3500, activeMode);
    };

    const handleNextQuestion = () => {
      if (quizIndex + 1 >= quizQuestions.length) {
        const finalCorrect = quizCorrect;
        onCompleteSession({
          id: `sess_${Date.now()}`,
          mode: activeMode,
          collectionId: selectedCollection,
          totalItems: quizQuestions.length,
          correctCount: finalCorrect,
          xpEarned: calculateSessionXP(finalCorrect, quizQuestions.length, activeMode),
          durationSec: Math.max(5, Math.round((Date.now() - sessionStartMs) / 1000)),
          completedAt: new Date().toISOString(),
        });
        setQuizDone(true);
      } else {
        setQuizIndex((i) => i + 1);
        setSelectedChoice(null);
        setTypedInput('');
        setQuizChecked(false);
      }
    };

    return (
      <div className="max-w-xl mx-auto space-y-5">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
            {quizIndex + 1} / {quizQuestions.length}
          </span>
          <button
            type="button"
            onClick={closeRunner}
            className="min-h-[38px] px-3.5 rounded-xl bg-slate-200 dark:bg-white/[0.08] text-xs font-semibold text-slate-800 dark:text-white"
          >
            {lang === 'fa' ? 'خروج' : 'Exit'}
          </button>
        </div>

        <div className="glass-card-elevated rounded-3xl p-6 space-y-5">
          {isListening ? (
            <div className="text-center space-y-3 py-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'fa' ? 'به تلفظ گوش دهید و معنی صحیح را انتخاب کنید' : 'Listen to the word and pick its Persian meaning'}
              </p>
              <button
                type="button"
                onClick={() => speakEnglishWord(q.word.englishWord, settings.preferredAccent, settings.speechRate, lang)}
                className="mx-auto min-h-[56px] px-6 rounded-2xl bg-sky-500/15 border border-sky-400/35 text-sky-600 dark:text-sky-300 font-semibold flex items-center gap-2.5"
              >
                <Volume2 className="w-5 h-5" />
                <span>{lang === 'fa' ? 'پخش تلفظ' : 'Play Pronunciation'}</span>
              </button>
              <div className="font-mono-tabular text-xs text-slate-400">{q.subPrompt}</div>
            </div>
          ) : isPronunciation ? (
            <div className="text-center space-y-4 py-3">
              <div dir="ltr" className="font-display text-3xl font-extrabold text-slate-900 dark:text-white">
                {q.word.englishWord}
              </div>
              <div dir="ltr" className="font-mono-tabular text-sm text-slate-500 dark:text-slate-300">
                {q.word.ipaPronunciation}
              </div>
              <div dir="rtl" className="font-persian text-base text-slate-600 dark:text-slate-300">
                {q.word.persianMeaning}
              </div>
              <div className="flex items-center justify-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => speakEnglishWord(q.word.englishWord, 'us', 0.78, lang)}
                  className="min-h-[42px] px-4 rounded-xl bg-slate-100 dark:bg-white/[0.08] text-xs font-semibold flex items-center gap-2"
                >
                  <Volume2 className="w-4 h-4 text-sky-400" />
                  <span>🇺🇸 {lang === 'fa' ? 'تلفظ آهسته' : 'US Slow'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => speakEnglishWord(q.word.englishWord, 'us', 1.0, lang)}
                  className="min-h-[42px] px-4 rounded-xl bg-sky-500/15 border border-sky-400/35 text-xs font-semibold flex items-center gap-2"
                >
                  <Volume2 className="w-4 h-4 text-sky-400" />
                  <span>🇺🇸 {lang === 'fa' ? 'تلفظ آمریکایی' : 'US Normal'}</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSpokenConfirmations((n) => n + 1);
                  setQuizCorrect((c) => c + 1);
                  onGradeWord(q.word, 'good', 2000, 'pronunciation_practice');
                  handleNextQuestion();
                }}
                className="w-full min-h-[48px] rounded-2xl bg-emerald-500 text-slate-950 font-bold text-sm"
              >
                {lang === 'fa' ? `تلفظ را تمرین کردم (${spokenConfirmations + 1})` : 'I Practiced Saying This Word'}
              </button>
            </div>
          ) : (
            <div className="space-y-2 text-center">
              <div
                dir={q.mode === 'spelling_practice' ? 'rtl' : 'ltr'}
                className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug"
              >
                {q.prompt}
              </div>
              {q.subPrompt && (
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  {q.subPrompt}
                </p>
              )}
            </div>
          )}

          {q.options && !isPronunciation && (
            <div className="grid grid-cols-1 gap-2.5">
              {q.options.map((opt) => {
                const isSelected = selectedChoice === opt;
                const isRight = opt === q.correctAnswer;
                let style =
                  'bg-slate-100 dark:bg-white/[0.05] border-slate-200 dark:border-white/[0.1] text-slate-800 dark:text-white hover:border-sky-400/50';
                if (quizChecked) {
                  if (isRight) {
                    style = 'bg-emerald-500/20 border-emerald-400 text-emerald-700 dark:text-emerald-200';
                  } else if (isSelected) {
                    style = 'bg-rose-500/20 border-rose-400 text-rose-700 dark:text-rose-200';
                  }
                }
                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={quizChecked}
                    onClick={() => submitOption(opt)}
                    className={`w-full min-h-[48px] px-4 py-3 rounded-2xl border text-sm font-medium flex items-center justify-between gap-2 transition-all ${style}`}
                  >
                    <span>{opt}</span>
                    {quizChecked && isRight && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
                    {quizChecked && isSelected && !isRight && <XCircle className="w-4 h-4 text-rose-400 shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}

          {isSpelling && (
            <div className="space-y-3">
              <p className="text-xs text-slate-500 dark:text-slate-400 text-center">{q.hint}</p>
              <input
                type="text"
                dir="ltr"
                value={typedInput}
                disabled={quizChecked}
                onChange={(e) => setTypedInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') submitSpelling();
                }}
                placeholder="Type English word..."
                className="w-full min-h-[48px] px-4 rounded-2xl bg-white dark:bg-white/[0.06] border border-slate-300 dark:border-white/[0.14] text-center font-display text-lg text-slate-900 dark:text-white focus:outline-none focus:border-sky-400"
              />
              {!quizChecked ? (
                <button
                  type="button"
                  onClick={submitSpelling}
                  className="w-full min-h-[46px] rounded-2xl bg-sky-500 text-white font-semibold text-sm"
                >
                  {lang === 'fa' ? 'بررسی املا' : 'Check Spelling'}
                </button>
              ) : (
                <div
                  className={`p-3 rounded-xl text-center text-sm font-semibold ${
                    checkTextAnswer(typedInput, q.correctAnswer)
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : 'bg-rose-500/15 text-rose-400'
                  }`}
                >
                  {checkTextAnswer(typedInput, q.correctAnswer)
                    ? lang === 'fa'
                      ? 'کاملاً صحیح!'
                      : 'Exact match!'
                    : `${lang === 'fa' ? 'پاسخ صحیح:' : 'Correct spelling:'} ${q.correctAnswer}`}
                </div>
              )}
            </div>
          )}

          {quizChecked && !isPronunciation && (
            <button
              type="button"
              onClick={handleNextQuestion}
              className="w-full min-h-[48px] rounded-2xl bg-gradient-to-r from-[#5A6AF8] to-[#805AF9] text-white font-semibold text-sm"
            >
              {quizIndex + 1 >= quizQuestions.length
                ? lang === 'fa'
                  ? 'پایان و ثبت نتیجه'
                  : 'Finish Session'
                : lang === 'fa'
                ? 'سوال بعدی'
                : 'Next Question'}
            </button>
          )}
        </div>
      </div>
    );
  }

  // Learn Mode Selector Hub
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {t(lang, 'navLearn')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {lang === 'fa'
              ? `یادگیری از کل گنجینه ${words.length.toLocaleString()} لغت انگلیسی آمریکایی در ۱۰ حالت تعاملی`
              : `Study from all ${words.length.toLocaleString()} American English words across 10 interactive modes`}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {MODES.map((m) => {
          const Icon = m.icon;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => launchMode(m.id)}
              className="glass-surface rounded-2xl p-5 text-start hover:border-sky-400/45 transition-all flex items-start gap-4 group"
            >
              <div className="w-11 h-11 rounded-xl bg-sky-500/12 border border-sky-400/20 flex items-center justify-center shrink-0 text-sky-500 dark:text-sky-400 group-hover:scale-105 transition-transform">
                <Icon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="font-display font-bold text-base text-slate-900 dark:text-white">
                  {lang === 'fa' ? m.titleFa : m.titleEn}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  {lang === 'fa' ? m.descFa : m.descEn}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
