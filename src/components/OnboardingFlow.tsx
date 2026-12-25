import { useState } from 'react';
import { ArrowRight, Check, Sparkles, Volume2 } from 'lucide-react';
import type { InterfaceLanguage, LearningDirection } from '../core/types';
import { speakEnglishWord } from '../services/audioService';

interface OnboardingFlowProps {
  initialLanguage: InterfaceLanguage;
  onComplete: (updates: {
    name: string;
    dailyNewWordGoal: number;
    learningDirection: LearningDirection;
    interfaceLanguage: InterfaceLanguage;
  }) => void;
  onSkip: () => void;
}

export function OnboardingFlow({ initialLanguage, onComplete, onSkip }: OnboardingFlowProps) {
  const [lang, setLang] = useState<InterfaceLanguage>(initialLanguage);
  const [name, setName] = useState('Amir Hosseini');
  const [dailyNewWordGoal, setDailyNewWordGoal] = useState(20);
  const [learningDirection, setLearningDirection] = useState<LearningDirection>('en_to_fa');

  const isFa = lang === 'fa';

  return (
    <div
      dir={isFa ? 'rtl' : 'ltr'}
      className="min-h-dvh bg-daylight-canvas dark:bg-midnight-canvas flex items-start justify-center overflow-y-auto app-safe-modal-pad"
    >
      <div className="w-full max-w-2xl my-auto glass-card-elevated rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-sky-400 via-indigo-500 to-violet-600 flex items-center justify-center text-white font-display font-bold text-xl">
              L
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                {isFa ? 'به لومینالکس خوش آمدید' : 'Welcome to LuminaLex'}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isFa
                  ? 'گنجینه یکپارچه ۲٬۰۰۰ واژه غنی‌شده انگلیسی آمریکایی — کاملاً آفلاین و بدون نیاز به ثبت‌نام'
                  : 'Unified 2,000 enriched American English-Persian vocabulary studio — 100% offline, guest-ready'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLang(isFa ? 'en' : 'fa')}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              {isFa ? 'English UI' : 'رابط فارسی'}
            </button>
            <button
              type="button"
              onClick={onSkip}
              className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              {isFa ? 'رد کردن' : 'Skip'}
            </button>
          </div>
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
            {isFa ? 'نام شما (حالت مهمان محلی)' : 'Your Name (Local Guest Mode)'}
          </span>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-white/[0.05] border border-slate-200 dark:border-white/[0.12] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-sky-400"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {isFa ? 'تعداد لغت روزانه' : 'Daily Word Goal'}
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {[10, 20, 30].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setDailyNewWordGoal(num)}
                  className={`min-h-[42px] rounded-xl text-xs font-bold tabular-nums ${
                    dailyNewWordGoal === num
                      ? 'bg-sky-500 text-white'
                      : 'bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {num}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {isFa ? 'جهت کارت‌ها' : 'Card Direction'}
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setLearningDirection('en_to_fa')}
                className={`min-h-[42px] rounded-xl text-xs font-semibold ${
                  learningDirection === 'en_to_fa'
                    ? 'bg-sky-500 text-white'
                    : 'bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300'
                }`}
              >
                EN → FA
              </button>
              <button
                type="button"
                onClick={() => setLearningDirection('fa_to_en')}
                className={`min-h-[42px] rounded-xl text-xs font-semibold ${
                  learningDirection === 'fa_to_en'
                    ? 'bg-sky-500 text-white'
                    : 'bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300'
                }`}
              >
                FA → EN
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {isFa ? 'لهجه و تلفظ آفلاین' : 'Offline Accent'}
            </span>
            <button
              type="button"
              onClick={() => speakEnglishWord('Welcome', 'us', 1.0, lang)}
              className="w-full min-h-[42px] px-3 rounded-xl bg-sky-500/15 border border-sky-400/35 text-xs font-semibold text-sky-700 dark:text-sky-200 flex items-center justify-center gap-2 hover:bg-sky-500/25 transition-colors"
            >
              <span>🇺🇸 {isFa ? 'آمریکایی (تست صدا)' : 'American (Test Audio)'}</span>
              <Volume2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            onComplete({
              name: name.trim() || 'Amir Hosseini',
              dailyNewWordGoal,
              learningDirection,
              interfaceLanguage: lang,
            })
          }
          className="w-full min-h-[52px] rounded-2xl bg-gradient-to-r from-[#5A6AF8] to-[#805AF9] text-white font-display font-bold text-base flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/30 hover:brightness-110 transition-all"
        >
          <Sparkles className="w-4 h-4" />
          <span>{isFa ? 'شروع یادگیری حرفه‌ای' : 'Start Learning Now'}</span>
          {isFa ? <Check className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
}
