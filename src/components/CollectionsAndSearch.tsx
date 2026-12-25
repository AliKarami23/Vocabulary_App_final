import { useEffect, useMemo, useState } from 'react';
import {
  Download,
  Plus,
  Search,
  Star,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { formatPos, formatStatus, t } from '../core/i18n';
import {
  exportVocabularyToCSV,
  exportVocabularyToJSON,
  importVocabularyFromText,
  isDuplicateEnglishWord,
} from '../core/importExport';
import { searchVocabulary } from '../core/searchEngine';
import type { ComputedStats } from '../core/statsEngine';
import type {
  AppSettings,
  CEFRLevel,
  LearningStatus,
  PartOfSpeech,
  SearchFilters,
  VocabularyCollection,
  VocabularyEntry,
} from '../core/types';
import { speakEnglishWord } from '../services/audioService';

interface CollectionsAndSearchProps {
  words: VocabularyEntry[];
  collections: VocabularyCollection[];
  stats: ComputedStats;
  settings: AppSettings;
  onSelectWord: (word: VocabularyEntry) => void;
  onAddWord: (word: VocabularyEntry) => void;
  onImportWords: (words: VocabularyEntry[]) => void;
  onClose?: () => void;
}

const PAGE_SIZE = 60;

export function CollectionsAndSearch({
  words,
  settings,
  onSelectWord,
  onAddWord,
  onImportWords,
  onClose,
}: CollectionsAndSearchProps) {
  const lang = settings.interfaceLanguage;
  const [filters, setFilters] = useState<SearchFilters>({
    query: '',
    cefrLevel: 'ALL',
    partOfSpeech: 'ALL',
    collectionId: 'ALL',
    learningStatus: 'ALL',
    favoritesOnly: false,
    difficulty: 'ALL',
  });
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Add Word Modal
  const [showAddWord, setShowAddWord] = useState(false);
  const [newEn, setNewEn] = useState('');
  const [newFa, setNewFa] = useState('');
  const [newIpa, setNewIpa] = useState('');
  const [newPos, setNewPos] = useState<PartOfSpeech>('noun');
  const [newCefr, setNewCefr] = useState<CEFRLevel>('B1');
  const [newExEn, setNewExEn] = useState('');
  const [newExFa, setNewExFa] = useState('');
  const [newSyn, setNewSyn] = useState('');
  const [wordError, setWordError] = useState<string | null>(null);

  // Import/Export state
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState('');
  const [importReport, setImportReport] = useState<string | null>(null);

  const results = useMemo(() => searchVocabulary(words, filters), [words, filters]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [filters, words.length]);

  const displayedResults = useMemo(() => results.slice(0, visibleCount), [results, visibleCount]);

  const handleSaveNewWord = () => {
    const en = newEn.trim();
    const fa = newFa.trim();
    if (!en || !fa) {
      setWordError(lang === 'fa' ? 'واژه انگلیسی و معنی فارسی الزامی است.' : 'English word and Persian meaning are required.');
      return;
    }
    const dup = isDuplicateEnglishWord(en, words);
    if (dup) {
      setWordError(
        lang === 'fa'
          ? `هشدار: واژه «${dup.englishWord}» هم‌اکنون با معنی «${dup.persianMeaning}» در بانک لغات وجود دارد.`
          : `Duplicate warning: "${dup.englishWord}" already exists (${dup.persianMeaning}).`
      );
      return;
    }
    const now = new Date().toISOString();
    const entry: VocabularyEntry = {
      id: `user_${Date.now()}`,
      englishWord: en,
      persianMeaning: fa,
      alternativePersianMeanings: [],
      englishDefinition: '',
      ipaPronunciation: newIpa.trim(),
      partOfSpeech: newPos,
      cefrLevel: newCefr,
      difficulty: 2,
      examples: newExEn.trim() ? [{ en: newExEn.trim(), fa: newExFa.trim() || fa }] : [],
      synonyms: newSyn.split(',').map((s) => s.trim()).filter(Boolean),
      antonyms: [],
      collocations: [],
      phrasalExpressions: [],
      wordFamily: [],
      commonMistakes: '',
      usageNotes: '',
      tags: ['custom', 'american-english'],
      topic: 'all',
      collectionIds: ['all'],
      frequencyLevel: 'medium',
      isFavorite: false,
      personalNotes: '',
      learningStatus: 'NEW',
      stability: 0.5,
      difficultyScore: 5.0,
      elapsedDays: 0,
      repetitionInterval: 0,
      lapses: 0,
      nextReviewDate: null,
      lastReviewedDate: null,
      totalReviewCount: 0,
      successfulReviewCount: 0,
      createdAt: now,
      updatedAt: now,
      syncState: 'local',
    };
    onAddWord(entry);
    setNewEn('');
    setNewFa('');
    setNewIpa('');
    setNewExEn('');
    setNewExFa('');
    setNewSyn('');
    setWordError(null);
    setShowAddWord(false);
  };

  const handleImportSubmit = () => {
    const res = importVocabularyFromText(importText, words, 'all');
    if (res.added.length > 0) {
      onImportWords(res.added);
    }
    const summaryParts = [
      lang === 'fa' ? `افزوده‌شده: ${res.added.length}` : `Added: ${res.added.length}`,
      lang === 'fa' ? `تکراری ردشده: ${res.duplicatesSkipped.length}` : `Duplicates skipped: ${res.duplicatesSkipped.length}`,
      res.errors.length > 0 ? `${lang === 'fa' ? 'خطاها:' : 'Errors:'} ${res.errors[0]}` : '',
    ].filter(Boolean);
    setImportReport(summaryParts.join(' · '));
  };

  const triggerDownload = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            {lang === 'fa' ? 'گنجینه کامل و جستجوی لغات' : 'Complete Vocabulary Search'}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {lang === 'fa'
              ? `${results.length.toLocaleString()} لغت انگلیسی آمریکایی (کاملاً آفلاین و یکپارچه)`
              : `${results.length.toLocaleString()} American English words — 100% offline unified bank`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAddWord(true)}
            className="min-h-[40px] px-3.5 rounded-xl bg-gradient-to-r from-[#5A6AF8] to-[#805AF9] text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>{t(lang, 'addWord')}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowImport((v) => !v)}
            className="min-h-[40px] px-3 rounded-xl bg-slate-200/70 dark:bg-white/[0.06] text-xs font-semibold text-slate-800 dark:text-white flex items-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{lang === 'fa' ? 'ورودی' : 'Import'}</span>
          </button>
          <button
            type="button"
            onClick={() => triggerDownload(exportVocabularyToJSON(words), 'luminalex-vocab.json', 'application/json')}
            className="min-h-[40px] px-3 rounded-xl bg-slate-200/70 dark:bg-white/[0.06] text-xs font-semibold text-slate-800 dark:text-white flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>JSON</span>
          </button>
          <button
            type="button"
            onClick={() => triggerDownload(exportVocabularyToCSV(words), 'luminalex-vocab.csv', 'text/csv')}
            className="min-h-[40px] px-3 rounded-xl bg-slate-200/70 dark:bg-white/[0.06] text-xs font-semibold text-slate-800 dark:text-white flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-slate-200/70 dark:bg-white/[0.06]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Import Box */}
      {showImport && (
        <div className="glass-surface rounded-2xl p-4 space-y-3">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            {lang === 'fa'
              ? 'متن CSV یا JSON را اینجا جای‌گذاری کنید (مثال CSV: englishWord,persianMeaning,ipaPronunciation)'
              : 'Paste CSV or JSON vocabulary data below (e.g. englishWord,persianMeaning,ipa)'}
          </div>
          <textarea
            rows={4}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder="Euphoria,سرخوشی شدید,/juːˈfɔː.ri.ə/"
            className="w-full p-3 rounded-xl bg-white dark:bg-white/[0.05] border border-slate-200 dark:border-white/[0.12] text-xs font-mono text-slate-900 dark:text-white"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleImportSubmit}
              className="min-h-[38px] px-4 rounded-xl bg-sky-500 text-white text-xs font-semibold"
            >
              {lang === 'fa' ? 'اعتبارسنجی و افزودن' : 'Validate & Import'}
            </button>
            {importReport && (
              <span className="text-xs text-sky-600 dark:text-sky-300 font-medium">{importReport}</span>
            )}
          </div>
        </div>
      )}

      {/* Add Word Form */}
      {showAddWord && (
        <div className="glass-card-elevated rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
              {t(lang, 'addWord')}
            </h3>
            <button
              type="button"
              onClick={() => setShowAddWord(false)}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-slate-200/70 dark:bg-white/[0.06]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {wordError && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/30 text-xs text-rose-500 dark:text-rose-300">
              {wordError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              dir="ltr"
              value={newEn}
              onChange={(e) => setNewEn(e.target.value)}
              placeholder="English word *"
              className="min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-white/[0.05] border border-slate-200 dark:border-white/[0.12] text-sm"
            />
            <input
              type="text"
              dir="rtl"
              value={newFa}
              onChange={(e) => setNewFa(e.target.value)}
              placeholder="معنی فارسی *"
              className="min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-white/[0.05] border border-slate-200 dark:border-white/[0.12] text-sm font-persian"
            />
            <input
              type="text"
              dir="ltr"
              value={newIpa}
              onChange={(e) => setNewIpa(e.target.value)}
              placeholder="US IPA e.g. /ɪɡˈzæm.pəl/"
              className="min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-white/[0.05] border border-slate-200 dark:border-white/[0.12] text-sm font-mono"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={newPos}
                onChange={(e) => setNewPos(e.target.value as PartOfSpeech)}
                className="min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#131C35] border border-slate-200 dark:border-white/[0.12] text-xs"
              >
                <option value="noun">Noun</option>
                <option value="verb">Verb</option>
                <option value="adjective">Adjective</option>
                <option value="adverb">Adverb</option>
                <option value="preposition">Preposition</option>
                <option value="conjunction">Conjunction</option>
                <option value="pronoun">Pronoun</option>
                <option value="determiner">Determiner</option>
                <option value="modal_verb">Modal Verb</option>
                <option value="interjection">Interjection</option>
                <option value="phrase">Phrase</option>
                <option value="phrasal_verb">Phrasal Verb</option>
                <option value="idiom">Idiom</option>
              </select>
              <select
                value={newCefr}
                onChange={(e) => setNewCefr(e.target.value as CEFRLevel)}
                className="min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#131C35] border border-slate-200 dark:border-white/[0.12] text-xs"
              >
                {(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as CEFRLevel[]).map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </div>
            <input
              type="text"
              dir="ltr"
              value={newExEn}
              onChange={(e) => setNewExEn(e.target.value)}
              placeholder="Example sentence (English)"
              className="min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-white/[0.05] border border-slate-200 dark:border-white/[0.12] text-sm"
            />
            <input
              type="text"
              dir="rtl"
              value={newExFa}
              onChange={(e) => setNewExFa(e.target.value)}
              placeholder="ترجمه فارسی مثال"
              className="min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-white/[0.05] border border-slate-200 dark:border-white/[0.12] text-sm font-persian"
            />
            <input
              type="text"
              dir="ltr"
              value={newSyn}
              onChange={(e) => setNewSyn(e.target.value)}
              placeholder="Synonyms (comma separated)"
              className="sm:col-span-2 min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-white/[0.05] border border-slate-200 dark:border-white/[0.12] text-sm"
            />
          </div>
          <button
            type="button"
            onClick={handleSaveNewWord}
            className="min-h-[44px] px-6 rounded-xl bg-emerald-500 text-slate-950 font-bold text-sm"
          >
            {lang === 'fa' ? 'ذخیره واژه' : 'Save Word'}
          </button>
        </div>
      )}

      {/* Search Bar & Compact Filters (No Category Decks) */}
      <div className="space-y-4">
        <div className="glass-surface rounded-2xl p-4 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5" />
            <input
              type="search"
              value={filters.query}
              onChange={(e) => setFilters((f) => ({ ...f, query: e.target.value }))}
              placeholder={t(lang, 'searchPlaceholder')}
              className="w-full min-h-[44px] ps-10 pe-4 rounded-xl bg-white dark:bg-white/[0.05] border border-slate-200 dark:border-white/[0.12] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-sky-400"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by Part of Speech"
              value={filters.partOfSpeech}
              onChange={(e) => setFilters((f) => ({ ...f, partOfSpeech: e.target.value as PartOfSpeech | 'ALL' }))}
              className="min-h-[38px] px-3 rounded-xl bg-white dark:bg-[#131C35] border border-slate-200 dark:border-white/[0.1] text-xs"
            >
              <option value="ALL">{lang === 'fa' ? 'نقش: همه' : 'POS: All'}</option>
              <option value="noun">Noun</option>
              <option value="verb">Verb</option>
              <option value="adjective">Adjective</option>
              <option value="adverb">Adverb</option>
              <option value="preposition">Preposition</option>
              <option value="conjunction">Conjunction</option>
              <option value="pronoun">Pronoun</option>
              <option value="determiner">Determiner</option>
              <option value="modal_verb">Modal Verb</option>
              <option value="interjection">Interjection</option>
              <option value="phrase">Phrase</option>
              <option value="phrasal_verb">Phrasal Verb</option>
              <option value="idiom">Idiom</option>
            </select>

            <select
              aria-label="Filter by Status"
              value={filters.learningStatus}
              onChange={(e) => setFilters((f) => ({ ...f, learningStatus: e.target.value as LearningStatus | 'ALL' }))}
              className="min-h-[38px] px-3 rounded-xl bg-white dark:bg-[#131C35] border border-slate-200 dark:border-white/[0.1] text-xs"
            >
              <option value="ALL">{lang === 'fa' ? 'وضعیت: همه' : 'Status: All'}</option>
              {(['NEW', 'LEARNING', 'REVIEW', 'MASTERED', 'SUSPENDED'] as LearningStatus[]).map((s) => (
                <option key={s} value={s}>{formatStatus(s, lang)}</option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setFilters((f) => ({ ...f, favoritesOnly: !f.favoritesOnly }))}
              className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 border ${
                filters.favoritesOnly
                  ? 'bg-amber-500/20 border-amber-400 text-amber-500'
                  : 'bg-white dark:bg-white/[0.04] border-slate-200 dark:border-white/[0.1] text-slate-600 dark:text-slate-300'
              }`}
            >
              <Star className={`w-3.5 h-3.5 ${filters.favoritesOnly ? 'fill-amber-400' : ''}`} />
              <span>{t(lang, 'favoriteWords')}</span>
            </button>
          </div>
        </div>

        {/* Paginated Results */}
        {results.length === 0 ? (
          <div className="glass-surface rounded-2xl p-8 text-center space-y-3">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {lang === 'fa' ? 'واژه‌ای با این جستجو یافت نشد.' : 'No matching words found.'}
            </p>
            {filters.query.trim() && (
              <button
                type="button"
                onClick={() => {
                  setNewEn(filters.query.trim());
                  setShowAddWord(true);
                }}
                className="min-h-[40px] px-4 rounded-xl bg-sky-500 text-white text-xs font-semibold"
              >
                {lang === 'fa' ? `افزودن «${filters.query}» به بانک لغات` : `Add "${filters.query}" directly`}
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="glass-surface rounded-2xl divide-y divide-slate-200/70 dark:divide-white/[0.06]">
              {displayedResults.map((word) => (
                <div
                  key={word.id}
                  className="p-4 flex items-center justify-between gap-3 hover:bg-slate-100/60 dark:hover:bg-white/[0.03] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onSelectWord(word)}
                    className="flex-1 min-w-0 text-start"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span dir="ltr" className="font-display font-bold text-base text-slate-900 dark:text-white">
                        {word.englishWord}
                      </span>
                      <span dir="ltr" className="font-mono-tabular text-xs text-slate-400">
                        {word.ipaPronunciation}
                      </span>
                    </div>
                    <div dir="rtl" className="font-persian text-sm text-slate-600 dark:text-slate-300 mt-0.5 truncate">
                      {word.persianMeaning}
                    </div>
                    <div className="text-xs text-slate-400 mt-1">
                      {formatPos(word.partOfSpeech, lang)} · {formatStatus(word.learningStatus, lang)}
                    </div>
                  </button>

                  <button
                    type="button"
                    aria-label={`Pronounce ${word.englishWord}`}
                    onClick={() => speakEnglishWord(word.englishWord, 'us', settings.speechRate, lang)}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-slate-100 dark:bg-white/[0.06] text-sky-500 shrink-0"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            {visibleCount < results.length && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                  className="min-h-[42px] px-6 rounded-xl bg-slate-200/80 dark:bg-white/[0.08] hover:bg-sky-500/20 text-xs font-semibold text-slate-800 dark:text-white transition-colors"
                >
                  {lang === 'fa'
                    ? `نمایش ${Math.min(PAGE_SIZE, results.length - visibleCount)} لغت بیشتر (${displayedResults.length.toLocaleString()} از ${results.length.toLocaleString()})`
                    : `Show ${Math.min(PAGE_SIZE, results.length - visibleCount)} More (${displayedResults.length.toLocaleString()} / ${results.length.toLocaleString()})`}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
