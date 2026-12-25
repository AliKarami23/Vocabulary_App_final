import { useState } from 'react';
import {
  Bot,
  Edit3,
  PauseCircle,
  Send,
  Star,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { formatIntervalLabel } from '../core/fsrs';
import { formatPos, formatStatus, t } from '../core/i18n';
import type { AppSettings, ReviewLog, VocabularyCollection, VocabularyEntry } from '../core/types';
import { speakEnglishWord } from '../services/audioService';

interface WordDetailModalProps {
  word: VocabularyEntry;
  collections: VocabularyCollection[];
  wordLogs: ReviewLog[];
  settings: AppSettings;
  aiAvailable: boolean;
  onUpdateWord: (updated: VocabularyEntry) => void;
  onDeleteWord: (wordId: string) => void;
  onClose: () => void;
}

interface ChatItem {
  role: 'user' | 'assistant';
  text: string;
}

export function WordDetailModal({
  word,
  collections,
  wordLogs,
  settings,
  aiAvailable,
  onUpdateWord,
  onDeleteWord,
  onClose,
}: WordDetailModalProps) {
  const lang = settings.interfaceLanguage;
  const [notes, setNotes] = useState(word.personalNotes);
  const [speechRate, setSpeechRate] = useState(settings.speechRate);
  const [audioMsg, setAudioMsg] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [editFa, setEditFa] = useState(word.persianMeaning);
  const [editIpa, setEditIpa] = useState(word.ipaPronunciation);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // AI Assistant state
  const [aiMessages, setAiMessages] = useState<ChatItem[]>([]);
  const [aiInput, setAiInput] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const handleSpeak = () => {
    const res = speakEnglishWord(word.englishWord, 'us', speechRate, lang);
    setAudioMsg(!res.supported ? res.message ?? null : null);
  };

  const askAssistant = async (task: string, customQuestion?: string) => {
    setAiLoading(true);
    setAiError(null);
    const label = customQuestion?.trim() || task;
    const nextHistory = [...aiMessages, { role: 'user' as const, text: label }];
    if (customQuestion?.trim()) {
      setAiMessages(nextHistory);
      setAiInput('');
    }

    try {
      const resp = await fetch('/api/ai/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          word: word.englishWord,
          persianMeaning: word.persianMeaning,
          cefrLevel: word.cefrLevel,
          task,
          question: customQuestion,
          interfaceLanguage: lang,
          history: aiMessages,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setAiError(data.message || 'AI request failed.');
      } else {
        setAiMessages((prev) => [
          ...(customQuestion?.trim() ? prev : [...prev, { role: 'user' as const, text: task }]),
          { role: 'assistant' as const, text: String(data.answer ?? '') },
        ]);
      }
    } catch {
      setAiError(
        lang === 'fa'
          ? 'اتصال به سرور هوش مصنوعی برقرار نشد. یادگیری آفلاین بدون اختلال ادامه دارد.'
          : 'Unable to reach AI assistant server. Offline vocabulary features remain unaffected.'
      );
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={word.englishWord}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-start justify-center app-safe-modal-pad overflow-y-auto"
    >
      <div className="w-full max-w-2xl my-auto glass-card-elevated rounded-3xl p-5 sm:p-7 app-safe-modal-max-h space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 dir="ltr" className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                {word.englishWord}
              </h2>
              <span className="text-xs font-mono-tabular text-sky-500 font-semibold">
                {word.cefrLevel} · {formatPos(word.partOfSpeech, lang)}
                {word.topic && word.topic !== 'all' ? ` · ${word.topic}` : ''}
                {word.frequencyRank ? ` · #${word.frequencyRank}` : ''}
              </span>
            </div>
            <div dir="ltr" className="font-mono-tabular text-sm text-slate-500 dark:text-slate-300 mt-1">
              {word.ipaPronunciation || '/—/'}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Favorite"
              onClick={() => onUpdateWord({ ...word, isFavorite: !word.isFavorite })}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-slate-100 dark:bg-white/[0.06]"
            >
              <Star className={`w-4 h-4 ${word.isFavorite ? 'text-amber-400 fill-amber-400' : 'text-slate-400'}`} />
            </button>
            <button
              type="button"
              aria-label="Edit word"
              onClick={() => setEditing((v) => !v)}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300"
            >
              <Edit3 className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Close detail"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* American English Pronunciation Controls + Speed */}
        <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-slate-100/80 dark:bg-white/[0.04]">
          <button
            type="button"
            onClick={handleSpeak}
            className="min-h-[38px] px-4 rounded-xl bg-sky-500/15 border border-sky-400/35 text-xs font-semibold flex items-center gap-2 text-slate-900 dark:text-white"
          >
            <span>🇺🇸 {lang === 'fa' ? 'تلفظ آمریکایی' : 'American (US) Audio'}</span>
            <Volume2 className="w-3.5 h-3.5 text-sky-400" />
          </button>

          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              {lang === 'fa' ? 'سرعت:' : 'Speed:'}
            </span>
            {[0.75, 1.0, 1.2].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setSpeechRate(r)}
                className={`px-2 py-1 rounded-lg font-mono-tabular ${
                  speechRate === r ? 'bg-sky-500 text-white' : 'bg-white dark:bg-white/[0.06]'
                }`}
              >
                {r}x
              </button>
            ))}
          </div>
        </div>

        {audioMsg && (
          <div className="text-xs text-amber-500 bg-amber-500/10 rounded-xl px-3 py-2">{audioMsg}</div>
        )}

        {/* Inline Edit Form */}
        {editing ? (
          <div className="p-4 rounded-2xl bg-slate-100 dark:bg-white/[0.04] space-y-3">
            <input
              type="text"
              dir="rtl"
              value={editFa}
              onChange={(e) => setEditFa(e.target.value)}
              className="w-full min-h-[40px] px-3 rounded-xl bg-white dark:bg-white/[0.06] border border-slate-200 dark:border-white/[0.12] text-sm font-persian"
            />
            <input
              type="text"
              dir="ltr"
              value={editIpa}
              onChange={(e) => setEditIpa(e.target.value)}
              className="w-full min-h-[40px] px-3 rounded-xl bg-white dark:bg-white/[0.06] border border-slate-200 dark:border-white/[0.12] text-sm font-mono"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onUpdateWord({
                    ...word,
                    persianMeaning: editFa.trim() || word.persianMeaning,
                    ipaPronunciation: editIpa.trim(),
                    updatedAt: new Date().toISOString(),
                  });
                  setEditing(false);
                }}
                className="min-h-[38px] px-4 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold"
              >
                {lang === 'fa' ? 'ذخیره تغییرات' : 'Save Changes'}
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateWord({
                    ...word,
                    learningStatus: word.learningStatus === 'SUSPENDED' ? 'REVIEW' : 'SUSPENDED',
                    updatedAt: new Date().toISOString(),
                  })
                }
                className="min-h-[38px] px-3 rounded-xl bg-slate-200 dark:bg-white/10 text-xs font-semibold flex items-center gap-1.5"
              >
                <PauseCircle className="w-3.5 h-3.5" />
                <span>
                  {word.learningStatus === 'SUSPENDED'
                    ? lang === 'fa'
                      ? 'فعال‌سازی مجدد'
                      : 'Unsuspend'
                    : lang === 'fa'
                    ? 'تعلیق کارت'
                    : 'Suspend Card'}
                </span>
              </button>
            </div>
          </div>
        ) : (
          <div dir="rtl" className="space-y-1 text-start">
            <div className="font-persian text-2xl font-bold text-slate-900 dark:text-white">
              {word.persianMeaning}
            </div>
            {word.alternativePersianMeanings.length > 0 && (
              <div className="font-persian text-sm text-slate-500 dark:text-slate-300">
                {word.alternativePersianMeanings.join(' · ')}
              </div>
            )}
            {word.englishDefinition && (
              <p dir="ltr" className="text-xs text-slate-500 dark:text-slate-400 text-start pt-1">
                {word.englishDefinition}
              </p>
            )}
          </div>
        )}

        {/* Examples */}
        {word.examples.length > 0 && (
          <div className="space-y-2 pt-3 border-t border-slate-200/70 dark:border-white/[0.08]">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t(lang, 'exampleSentence')}
            </h3>
            {word.examples.map((ex, i) => (
              <div key={i} className="space-y-1">
                <p dir="ltr" className="text-sm text-slate-900 dark:text-white text-start">
                  “{ex.en}”
                </p>
                <p dir="rtl" className="font-persian text-xs sm:text-sm text-slate-600 dark:text-slate-300 text-start">
                  «{ex.fa}»
                </p>
              </div>
            ))}
          </div>
        )}

        {/* Lexical Grid: Synonyms, Antonyms, Collocations, Word Family, Mistakes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-200/70 dark:border-white/[0.08] text-xs">
          {word.synonyms.length > 0 && (
            <div>
              <div className="font-semibold text-slate-500 dark:text-slate-400 mb-0.5">{t(lang, 'synonyms')}</div>
              <div dir="ltr" className="text-slate-800 dark:text-slate-200 text-start">{word.synonyms.join(', ')}</div>
            </div>
          )}
          {word.antonyms.length > 0 && (
            <div>
              <div className="font-semibold text-slate-500 dark:text-slate-400 mb-0.5">{t(lang, 'antonyms')}</div>
              <div dir="ltr" className="text-slate-800 dark:text-slate-200 text-start">{word.antonyms.join(', ')}</div>
            </div>
          )}
          {word.collocations.length > 0 && (
            <div>
              <div className="font-semibold text-slate-500 dark:text-slate-400 mb-0.5">{t(lang, 'collocations')}</div>
              <div dir="ltr" className="text-slate-800 dark:text-slate-200 text-start">{word.collocations.join(' · ')}</div>
            </div>
          )}
          {word.wordFamily.length > 0 && (
            <div>
              <div className="font-semibold text-slate-500 dark:text-slate-400 mb-0.5">{t(lang, 'wordFamily')}</div>
              <div dir="ltr" className="text-slate-800 dark:text-slate-200 text-start">{word.wordFamily.join(', ')}</div>
            </div>
          )}
          {word.commonMistakes && (
            <div className="sm:col-span-2">
              <div className="font-semibold text-amber-500 mb-0.5">{t(lang, 'commonMistakes')}</div>
              <div dir="ltr" className="text-slate-700 dark:text-slate-300 text-start">{word.commonMistakes}</div>
            </div>
          )}
          {word.usageNotes && (
            <div className="sm:col-span-2">
              <div className="font-semibold text-sky-500 mb-0.5">{t(lang, 'usageNotes')}</div>
              <div dir="ltr" className="text-slate-700 dark:text-slate-300 text-start">{word.usageNotes}</div>
            </div>
          )}
        </div>

        {/* Learning History & Personal Notes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-200/70 dark:border-white/[0.08]">
          <div className="space-y-1.5 text-xs">
            <div className="font-semibold text-slate-500 dark:text-slate-400">
              {lang === 'fa' ? 'وضعیت و سابقه مرور' : 'Learning History'}
            </div>
            <div className="text-slate-700 dark:text-slate-200 tabular-nums">
              {formatStatus(word.learningStatus, lang)} · {word.totalReviewCount}{' '}
              {lang === 'fa' ? 'مرور' : 'reviews'} ({word.successfulReviewCount}{' '}
              {lang === 'fa' ? 'موفق' : 'correct'})
            </div>
            {word.repetitionInterval > 0 && (
              <div className="text-sky-500 tabular-nums">
                {lang === 'fa' ? 'مرور بعدی:' : 'Next review:'}{' '}
                {formatIntervalLabel(word.repetitionInterval, lang)}
              </div>
            )}
            {wordLogs.length > 0 && (
              <div className="text-[11px] text-slate-400">
                {lang === 'fa' ? 'آخرین ثبت:' : 'Last reviewed:'}{' '}
                {new Date(wordLogs[wordLogs.length - 1].reviewedAt).toLocaleDateString()}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
              {t(lang, 'personalNotes')}
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={lang === 'fa' ? 'یادداشت شخصی برای این واژه...' : 'Personal memory note...'}
              className="w-full p-2.5 rounded-xl bg-white dark:bg-white/[0.05] border border-slate-200 dark:border-white/[0.12] text-xs"
            />
            <button
              type="button"
              onClick={() =>
                onUpdateWord({
                  ...word,
                  personalNotes: notes,
                  updatedAt: new Date().toISOString(),
                })
              }
              className="min-h-[34px] px-3 rounded-lg bg-slate-200 dark:bg-white/10 text-xs font-semibold"
            >
              {t(lang, 'saveNote')}
            </button>
          </div>
        </div>

        {/* Optional Gemini AI Vocabulary Assistant */}
        <div className="p-4 rounded-2xl bg-indigo-500/8 border border-indigo-400/20 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-display font-bold text-indigo-600 dark:text-indigo-300">
              <Bot className="w-4 h-4" />
              <span>{t(lang, 'askAi')}</span>
            </div>
            {!aiAvailable && (
              <span className="text-[11px] text-slate-400">
                {lang === 'fa' ? 'اختیاری (نیازمند کلید سرور)' : 'Optional (server key required)'}
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['context', lang === 'fa' ? 'توضیح کاربردی' : 'Context & Register'],
                ['compare', lang === 'fa' ? 'مقایسه با مترادف‌ها' : 'Compare Similar'],
                ['mnemonic', lang === 'fa' ? 'تکنیک حفظ کردن' : 'Memory Mnemonic'],
                ['examples', lang === 'fa' ? '۳ مثال جدید' : '3 More Examples'],
                ['mistakes', lang === 'fa' ? 'اشتباهات رایج' : 'Common Traps'],
              ] as const
            ).map(([task, label]) => (
              <button
                key={task}
                type="button"
                disabled={aiLoading}
                onClick={() => askAssistant(task)}
                className="px-2.5 py-1.5 rounded-xl bg-white/80 dark:bg-white/[0.07] hover:bg-indigo-500/20 text-[11px] font-semibold text-slate-800 dark:text-slate-200 disabled:opacity-50"
              >
                {label}
              </button>
            ))}
          </div>

          {aiError && <p className="text-xs text-amber-500">{aiError}</p>}

          {aiMessages.length > 0 && (
            <div className="space-y-2 max-h-48 overflow-y-auto pt-1">
              {aiMessages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`p-3 rounded-xl text-xs leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-sky-500/15 text-sky-700 dark:text-sky-200'
                      : 'bg-white/90 dark:bg-white/[0.06] text-slate-800 dark:text-slate-100'
                  }`}
                >
                  {msg.text}
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={aiInput}
              onChange={(e) => setAiInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && aiInput.trim()) askAssistant('custom', aiInput);
              }}
              placeholder={
                lang === 'fa'
                  ? `سوالی درباره "${word.englishWord}" بپرسید...`
                  : `Ask anything about "${word.englishWord}"...`
              }
              className="flex-1 min-h-[40px] px-3 rounded-xl bg-white dark:bg-white/[0.06] border border-slate-200 dark:border-white/[0.12] text-xs"
            />
            <button
              type="button"
              disabled={aiLoading || !aiInput.trim()}
              onClick={() => askAssistant('custom', aiInput)}
              aria-label="Send AI question"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-indigo-500 text-white disabled:opacity-45"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Delete Word with Confirmation */}
        <div className="flex items-center justify-between pt-2">
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="text-xs text-rose-500 hover:underline flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{lang === 'fa' ? 'حذف این واژه' : 'Delete this word'}</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-xs text-rose-500 font-semibold">
                {lang === 'fa' ? 'حذف دائمی شود؟' : 'Confirm delete?'}
              </span>
              <button
                type="button"
                onClick={() => {
                  onDeleteWord(word.id);
                  onClose();
                }}
                className="px-3 py-1.5 rounded-lg bg-rose-500 text-white text-xs font-bold"
              >
                {lang === 'fa' ? 'بله، حذف شود' : 'Yes, Delete'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-white/10 text-xs"
              >
                {lang === 'fa' ? 'انصراف' : 'Cancel'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
