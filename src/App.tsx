import { useEffect, useMemo, useState } from 'react';
import { scheduleNextReview } from './core/fsrs';
import { createSeedVocabulary } from './core/seedVocabulary';
import { computeStatistics } from './core/statsEngine';
import type {
  LearningModeId,
  LearningSessionSummary,
  ReviewGrade,
  ReviewLog,
  VocabularyEntry,
} from './core/types';
import { CollectionsAndSearch } from './components/CollectionsAndSearch';
import { HomeDashboard } from './components/HomeDashboard';
import { LearnHub } from './components/LearnHub';
import { NavigationChrome, type AppTab } from './components/NavigationChrome';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OnboardingFlow } from './components/OnboardingFlow';
import { ReviewScreen } from './components/ReviewScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { StatisticsScreen } from './components/StatisticsScreen';
import { WordDetailModal } from './components/WordDetailModal';
import { preloadOfflinePronunciation } from './services/audioService';
import {
  calculateLevelFromXP,
  createInitialState,
  loadAppState,
  saveAppState,
  type AppPersistedState,
} from './services/storage';

export default function App() {
  const [state, setState] = useState<AppPersistedState | null>(null);
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [selectedWordId, setSelectedWordId] = useState<string | null>(null);
  const [learnCollectionId, setLearnCollectionId] = useState<string>('ALL');
  const [autoLaunchMode, setAutoLaunchMode] = useState<LearningModeId | null>(null);
  const [aiAvailable, setAiAvailable] = useState(false);

  const autostart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  useEffect(() => {
    let mounted = true;
    preloadOfflinePronunciation();
    loadAppState().then((loaded) => {
      if (!mounted) return;
      if (autostart && !loaded.profile.onboardingCompleted) {
        loaded.profile.onboardingCompleted = true;
      }
      setState(loaded);
    });
    const isStaticHost =
      import.meta.env.VITE_STATIC_HOST === 'true' ||
      (typeof window !== 'undefined' && window.location.hostname.endsWith('github.io'));
    if (!isStaticHost && (typeof navigator === 'undefined' || navigator.onLine)) {
      fetch(`${import.meta.env.BASE_URL}api/health`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (mounted && d) setAiAvailable(Boolean(d?.aiConfigured));
        })
        .catch(() => {});
    }
    return () => {
      mounted = false;
    };
  }, [autostart]);

  // Persist every state mutation locally
  useEffect(() => {
    if (state) {
      saveAppState(state);
    }
  }, [state]);

  // Apply RTL/LTR direction, theme class, and font scale to <html>
  useEffect(() => {
    if (!state) return;
    const html = document.documentElement;
    const lang = state.settings.interfaceLanguage;
    html.lang = lang;
    html.dir = lang === 'fa' ? 'rtl' : 'ltr';

    const prefersDark =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-color-scheme: dark)').matches;
    const isDark =
      state.settings.theme === 'dark' ||
      (state.settings.theme === 'system' && prefersDark);
    html.classList.toggle('dark', isDark);

    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', isDark ? '#090E1C' : '#F4F7FB');
    }

    html.style.fontSize =
      state.settings.fontSizeScale === 'compact'
        ? '14px'
        : state.settings.fontSizeScale === 'large'
        ? '18px'
        : '16px';
  }, [state]);

  const stats = useMemo(() => {
    if (!state) return null;
    return computeStatistics(state.words, state.collections, state.reviewLogs, state.sessions, 7);
  }, [state]);

  const selectedWord = useMemo(
    () => state?.words.find((w) => w.id === selectedWordId) ?? null,
    [state, selectedWordId]
  );

  if (!state || !stats) {
    return (
      <div className="min-h-screen bg-midnight-canvas flex items-center justify-center p-6">
        <div className="w-10 h-10 rounded-full border-2 border-sky-400 border-t-transparent animate-spin" />
      </div>
    );
  }

  if (!state.profile.onboardingCompleted) {
    return (
      <OnboardingFlow
        initialLanguage={state.settings.interfaceLanguage}
        onComplete={(updates) => {
          setState((prev) =>
            prev
              ? {
                  ...prev,
                  profile: {
                    ...prev.profile,
                    name: updates.name,
                    onboardingCompleted: true,
                  },
                  settings: {
                    ...prev.settings,
                    dailyNewWordGoal: updates.dailyNewWordGoal,
                    learningDirection: updates.learningDirection,
                    preferredAccent: 'us',
                    interfaceLanguage: updates.interfaceLanguage,
                  },
                }
              : prev
          );
        }}
        onSkip={() => {
          setState((prev) =>
            prev ? { ...prev, profile: { ...prev.profile, onboardingCompleted: true } } : prev
          );
        }}
      />
    );
  }

  const handleGradeWord = (
    word: VocabularyEntry,
    grade: ReviewGrade,
    responseTimeMs: number,
    mode: LearningModeId
  ) => {
    const now = new Date();
    const scheduled = scheduleNextReview(word, grade, now);
    const wasCorrect = grade !== 'again';
    const xpGain = grade === 'easy' ? 15 : grade === 'good' ? 10 : grade === 'hard' ? 7 : 3;

    const log: ReviewLog = {
      id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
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

    setState((prev) => {
      if (!prev) return prev;
      const nextXp = prev.profile.xp + xpGain;
      const lvl = calculateLevelFromXP(nextXp).level;
      return {
        ...prev,
        words: prev.words.map((w) =>
          w.id === word.id
            ? {
                ...w,
                stability: scheduled.stability,
                difficultyScore: scheduled.difficultyScore,
                repetitionInterval: scheduled.repetitionInterval,
                learningStatus: scheduled.learningStatus,
                nextReviewDate: scheduled.nextReviewDate,
                lapses: scheduled.lapses,
                lastReviewedDate: now.toISOString(),
                totalReviewCount: w.totalReviewCount + 1,
                successfulReviewCount: w.successfulReviewCount + (wasCorrect ? 1 : 0),
                updatedAt: now.toISOString(),
              }
            : w
        ),
        reviewLogs: [...prev.reviewLogs, log],
        profile: {
          ...prev.profile,
          xp: nextXp,
          level: lvl,
        },
      };
    });
  };

  const handleToggleFavorite = (wordId: string) => {
    setState((prev) =>
      prev
        ? {
            ...prev,
            words: prev.words.map((w) =>
              w.id === wordId ? { ...w, isFavorite: !w.isFavorite, updatedAt: new Date().toISOString() } : w
            ),
          }
        : prev
    );
  };

  const handleCompleteSession = (summary: LearningSessionSummary) => {
    setState((prev) => {
      if (!prev) return prev;
      const nextXp = prev.profile.xp + summary.xpEarned;
      return {
        ...prev,
        sessions: [...prev.sessions, summary],
        profile: {
          ...prev.profile,
          xp: nextXp,
          level: calculateLevelFromXP(nextXp).level,
        },
      };
    });
  };

  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  const isDarkTheme =
    state.settings.theme === 'dark' ||
    (state.settings.theme === 'system' && prefersDark);

  return (
    <div
      className={`min-h-screen ${
        isDarkTheme ? 'bg-midnight-canvas text-slate-100' : 'bg-daylight-canvas text-slate-900'
      } flex`}
    >
      <NavigationChrome
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setShowSearchModal(false);
          setActiveTab(tab);
        }}
        onOpenSearch={() => setShowSearchModal(true)}
        dueCount={stats.dueTodayCount}
        lang={state.settings.interfaceLanguage}
      />

      <main className="flex-1 min-w-0 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-10 pt-[max(1.25rem,env(safe-area-inset-top))] sm:pt-7 px-4 sm:px-6 lg:px-10 max-w-6xl mx-auto w-full">
        {showSearchModal ? (
          <CollectionsAndSearch
            words={state.words}
            collections={state.collections}
            stats={stats}
            settings={state.settings}
            onSelectWord={(w) => setSelectedWordId(w.id)}
            onAddWord={(entry) =>
              setState((prev) => (prev ? { ...prev, words: [entry, ...prev.words] } : prev))
            }
            onImportWords={(added) =>
              setState((prev) => (prev ? { ...prev, words: [...added, ...prev.words] } : prev))
            }
            onClose={() => setShowSearchModal(false)}
          />
        ) : activeTab === 'home' ? (
          <HomeDashboard
            profile={state.profile}
            settings={state.settings}
            stats={stats}
            collections={state.collections}
            words={state.words}
            onStartLearning={(colId) => {
              setLearnCollectionId(colId || 'ALL');
              setAutoLaunchMode(colId ? 'classic_flashcard' : state.settings.preferredLearningMode);
              setActiveTab('learn');
            }}
            onStartReview={() => setActiveTab('review')}
            onOpenSearch={() => setShowSearchModal(true)}
            onOpenCollections={() => setShowSearchModal(true)}
            onOpenWordDetail={(w) => setSelectedWordId(w.id)}
            onGoSettings={() => setActiveTab('settings')}
          />
        ) : activeTab === 'learn' ? (
          <LearnHub
            words={state.words}
            collections={state.collections}
            settings={state.settings}
            streakDays={stats.currentStreakDays}
            initialCollectionId={learnCollectionId}
            autoLaunchMode={autoLaunchMode}
            onClearAutoLaunch={() => setAutoLaunchMode(null)}
            onGradeWord={handleGradeWord}
            onCompleteSession={handleCompleteSession}
            onToggleFavorite={handleToggleFavorite}
            onOpenDetail={(w) => setSelectedWordId(w.id)}
          />
        ) : activeTab === 'review' ? (
          <ReviewScreen
            words={state.words}
            settings={state.settings}
            streakDays={stats.currentStreakDays}
            onGradeWord={handleGradeWord}
            onToggleFavorite={handleToggleFavorite}
            onOpenDetail={(w) => setSelectedWordId(w.id)}
            onStartMixedReview={() => {
              setAutoLaunchMode('mixed_review');
              setActiveTab('learn');
            }}
          />
        ) : activeTab === 'statistics' ? (
          <StatisticsScreen
            words={state.words}
            collections={state.collections}
            reviewLogs={state.reviewLogs}
            sessions={state.sessions}
            settings={state.settings}
          />
        ) : (
          <SettingsScreen
            profile={state.profile}
            settings={state.settings}
            words={state.words}
            onUpdateProfile={(profile) => setState((prev) => (prev ? { ...prev, profile } : prev))}
            onUpdateSettings={(settings) => setState((prev) => (prev ? { ...prev, settings } : prev))}
            onRestoreSample={() => {
              const seed = createSeedVocabulary();
              setState((prev) => {
                if (!prev) return prev;
                const existing = new Set(prev.words.map((w) => w.englishWord.toLowerCase()));
                const missing = seed.filter((s) => !existing.has(s.englishWord.toLowerCase()));
                return { ...prev, useEmptySeed: false, words: [...prev.words, ...missing] };
              });
            }}
            onResetProgress={() => {
              const fresh = createInitialState(true);
              fresh.profile.onboardingCompleted = true;
              fresh.settings = { ...state.settings, preferredAccent: 'us' };
              setState(fresh);
            }}
            onStartCleanDatabase={() => {
              setState((prev) =>
                prev
                  ? {
                      ...prev,
                      useEmptySeed: true,
                      words: [],
                      reviewLogs: [],
                      sessions: [],
                      profile: { ...prev.profile, xp: 0, level: 1 },
                    }
                  : prev
              );
            }}
          />
        )}
      </main>

      {selectedWord && (
        <WordDetailModal
          word={selectedWord}
          collections={state.collections}
          wordLogs={state.reviewLogs.filter((l) => l.wordId === selectedWord.id)}
          settings={state.settings}
          aiAvailable={aiAvailable}
          onUpdateWord={(updated) =>
            setState((prev) =>
              prev
                ? { ...prev, words: prev.words.map((w) => (w.id === updated.id ? updated : w)) }
                : prev
            )
          }
          onDeleteWord={(id) =>
            setState((prev) =>
              prev ? { ...prev, words: prev.words.filter((w) => w.id !== id) } : prev
            )
          }
          onClose={() => setSelectedWordId(null)}
        />
      )}
      <OfflineIndicator lang={state.settings.interfaceLanguage} />
    </div>
  );
}
