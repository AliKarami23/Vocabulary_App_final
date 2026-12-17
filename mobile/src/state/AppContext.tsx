import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { I18nManager, useColorScheme } from 'react-native';
import { scheduleNextReview } from '../core/fsrs';
import { computeStatistics, type ComputedStats } from '../core/statsEngine';
import type {
  AppSettings,
  LearningModeId,
  ReviewGrade,
  ReviewLog,
  UserProfile,
  VocabularyCollection,
  VocabularyEntry,
} from '../core/types';
import {
  DEFAULT_MOBILE_PROFILE,
  DEFAULT_MOBILE_SETTINGS,
  deleteCollectionById,
  deleteWordById,
  getDb,
  insertReviewLog,
  loadAllMobileData,
  resetAllMobileProgress,
  saveKV,
  upsertCollection,
  upsertWord,
} from '../db/repository';
import { resolvePalette, type ThemePalette } from '../theme/designSystem';

interface MobileContextValue {
  ready: boolean;
  words: VocabularyEntry[];
  collections: VocabularyCollection[];
  reviewLogs: ReviewLog[];
  profile: UserProfile;
  settings: AppSettings;
  stats: ComputedStats;
  palette: ThemePalette;
  gradeWord: (word: VocabularyEntry, grade: ReviewGrade, responseTimeMs: number, mode: LearningModeId) => Promise<void>;
  toggleFavorite: (wordId: string) => Promise<void>;
  addOrUpdateWord: (word: VocabularyEntry) => Promise<void>;
  removeWord: (wordId: string) => Promise<void>;
  addCollection: (col: VocabularyCollection) => Promise<void>;
  removeCollection: (colId: string) => Promise<void>;
  updateProfile: (next: UserProfile) => Promise<void>;
  updateSettings: (next: AppSettings) => Promise<void>;
  resetProgress: () => Promise<void>;
}

const AppContext = createContext<MobileContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const systemDark = useColorScheme() === 'dark';
  const [ready, setReady] = useState(false);
  const [words, setWords] = useState<VocabularyEntry[]>([]);
  const [collections, setCollections] = useState<VocabularyCollection[]>([]);
  const [reviewLogs, setReviewLogs] = useState<ReviewLog[]>([]);
  const [profile, setProfile] = useState<UserProfile>(DEFAULT_MOBILE_PROFILE);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_MOBILE_SETTINGS);

  useEffect(() => {
    loadAllMobileData().then((data) => {
      setWords(data.words);
      setCollections(data.collections);
      setReviewLogs(data.reviewLogs);
      setProfile(data.profile);
      setSettings(data.settings);
      const shouldRtl = data.settings.interfaceLanguage === 'fa';
      if (I18nManager.isRTL !== shouldRtl) {
        I18nManager.allowRTL(shouldRtl);
        I18nManager.forceRTL(shouldRtl);
      }
      setReady(true);
    });
  }, []);

  const stats = useMemo(
    () => computeStatistics(words, collections, reviewLogs, [], 7),
    [words, collections, reviewLogs]
  );

  const palette = useMemo(
    () => resolvePalette(settings.theme, systemDark),
    [settings.theme, systemDark]
  );

  const gradeWord = async (
    word: VocabularyEntry,
    grade: ReviewGrade,
    responseTimeMs: number,
    mode: LearningModeId
  ) => {
    const now = new Date();
    const scheduled = scheduleNextReview(word, grade, now);
    const wasCorrect = grade !== 'again';
    const xpGain = grade === 'easy' ? 15 : grade === 'good' ? 10 : grade === 'hard' ? 7 : 3;

    const updatedWord: VocabularyEntry = {
      ...word,
      ...scheduled,
      lastReviewedDate: now.toISOString(),
      totalReviewCount: word.totalReviewCount + 1,
      successfulReviewCount: word.successfulReviewCount + (wasCorrect ? 1 : 0),
      updatedAt: now.toISOString(),
    };

    const log: ReviewLog = {
      id: `log_${Date.now()}`,
      wordId: word.id,
      mode,
      grade,
      wasCorrect,
      responseTimeMs,
      previousStatus: word.learningStatus,
      newStatus: scheduled.learningStatus,
      scheduledDays: scheduled.repetitionInterval,
      reviewedAt: now.toISOString(),
    };

    const db = await getDb();
    await upsertWord(db, updatedWord);
    await insertReviewLog(log);

    const nextXp = profile.xp + xpGain;
    const nextProfile = { ...profile, xp: nextXp, level: Math.floor(nextXp / 150) + 1 };
    await saveKV('profile', nextProfile);

    setWords((prev) => prev.map((w) => (w.id === word.id ? updatedWord : w)));
    setReviewLogs((prev) => [...prev, log]);
    setProfile(nextProfile);
  };

  const toggleFavorite = async (wordId: string) => {
    const target = words.find((w) => w.id === wordId);
    if (!target) return;
    const updated = { ...target, isFavorite: !target.isFavorite, updatedAt: new Date().toISOString() };
    const db = await getDb();
    await upsertWord(db, updated);
    setWords((prev) => prev.map((w) => (w.id === wordId ? updated : w)));
  };

  const addOrUpdateWord = async (word: VocabularyEntry) => {
    const db = await getDb();
    await upsertWord(db, word);
    setWords((prev) => {
      const exists = prev.some((w) => w.id === word.id);
      return exists ? prev.map((w) => (w.id === word.id ? word : w)) : [word, ...prev];
    });
  };

  const removeWord = async (wordId: string) => {
    await deleteWordById(wordId);
    setWords((prev) => prev.filter((w) => w.id !== wordId));
  };

  const addCollection = async (col: VocabularyCollection) => {
    const db = await getDb();
    await upsertCollection(db, col);
    setCollections((prev) => [col, ...prev]);
  };

  const removeCollection = async (colId: string) => {
    await deleteCollectionById(colId);
    setCollections((prev) => prev.filter((c) => c.id !== colId));
  };

  const updateProfile = async (next: UserProfile) => {
    await saveKV('profile', next);
    setProfile(next);
  };

  const updateSettings = async (next: AppSettings) => {
    const normalized: AppSettings = { ...next, preferredAccent: 'us' };
    await saveKV('settings', normalized);
    setSettings(normalized);
  };

  const resetProgress = async () => {
    await resetAllMobileProgress();
    const fresh = await loadAllMobileData();
    setWords(fresh.words);
    setReviewLogs([]);
    const resetProf = { ...profile, xp: 0, level: 1 };
    await saveKV('profile', resetProf);
    setProfile(resetProf);
  };

  return (
    <AppContext.Provider
      value={{
        ready,
        words,
        collections,
        reviewLogs,
        profile,
        settings,
        stats,
        palette,
        gradeWord,
        toggleFavorite,
        addOrUpdateWord,
        removeWord,
        addCollection,
        removeCollection,
        updateProfile,
        updateSettings,
        resetProgress,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useMobileApp(): MobileContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useMobileApp must be used inside AppProvider');
  return ctx;
}
