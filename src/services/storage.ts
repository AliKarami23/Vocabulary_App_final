import { SEED_COLLECTIONS } from '../core/seedCollections';
import { createSeedVocabulary } from '../core/seedVocabulary';
import type {
  AppSettings,
  LearningSessionSummary,
  ReviewLog,
  UserProfile,
  VocabularyCollection,
  VocabularyEntry,
} from '../core/types';

export interface AppPersistedState {
  schemaVersion: number;
  words: VocabularyEntry[];
  collections: VocabularyCollection[];
  reviewLogs: ReviewLog[];
  sessions: LearningSessionSummary[];
  profile: UserProfile;
  settings: AppSettings;
  useEmptySeed?: boolean;
}

export interface CompactPersistedPayload {
  schemaVersion: number;
  useEmptySeed: boolean;
  deltasById: Record<string, Partial<VocabularyEntry>>;
  customWords: VocabularyEntry[];
  deletedIds: string[];
  reviewLogs: ReviewLog[];
  sessions: LearningSessionSummary[];
  profile: UserProfile;
  settings: AppSettings;
}

const STORAGE_KEY = 'luminalex_db_v3';
const PREV_STORAGE_KEY = 'luminalex_db_v2';
const LEGACY_KEY = 'luminalex_db_v1';
const DB_NAME = 'luminalex_sqlite_web';
const STORE_NAME = 'app_state';

export const DEFAULT_PROFILE: UserProfile = {
  name: 'Amir Hosseini',
  level: 1,
  xp: 0,
  proficiencyLevel: 'B1',
  learningGoal: 'daily',
  onboardingCompleted: false,
  isGuest: true,
  cloudEmail: null,
  lastSyncedAt: null,
};

export const DEFAULT_SETTINGS: AppSettings = {
  interfaceLanguage: 'fa',
  learningDirection: 'en_to_fa',
  theme: 'dark',
  preferredAccent: 'us',
  speechRate: 1.0,
  dailyNewWordGoal: 20,
  dailyReviewGoal: 40,
  preferredLearningMode: 'classic_flashcard',
  flashcard3DEnabled: true,
  soundEffectsEnabled: true,
  hapticFeedbackEnabled: true,
  gamificationEnabled: true,
  notificationsEnabled: false,
  reminderTime: '09:00',
  reminderCategories: {
    dailyGoal: true,
    dueReviews: true,
    streakReminder: true,
  },
  fontSizeScale: 'standard',
  highContrastMode: false,
  cloudSyncEnabled: false,
};

let cachedSeedWords: VocabularyEntry[] | null = null;
function getSeedWords(): VocabularyEntry[] {
  if (!cachedSeedWords) {
    cachedSeedWords = createSeedVocabulary();
  }
  return cachedSeedWords;
}

const MUTABLE_DELTA_KEYS: Array<keyof VocabularyEntry> = [
  'persianMeaning',
  'alternativePersianMeanings',
  'englishDefinition',
  'ipaPronunciation',
  'isFavorite',
  'personalNotes',
  'learningStatus',
  'stability',
  'difficultyScore',
  'elapsedDays',
  'repetitionInterval',
  'lapses',
  'nextReviewDate',
  'lastReviewedDate',
  'totalReviewCount',
  'successfulReviewCount',
  'updatedAt',
];

export function extractCompactPayload(state: AppPersistedState): CompactPersistedPayload {
  const seed = state.useEmptySeed ? [] : getSeedWords();
  const seedMap = new Map(seed.map((w) => [w.id, w]));
  const presentIds = new Set(state.words.map((w) => w.id));

  const deltasById: Record<string, Partial<VocabularyEntry>> = {};
  const customWords: VocabularyEntry[] = [];

  for (const w of state.words) {
    const base = seedMap.get(w.id);
    if (!base) {
      customWords.push(w);
      continue;
    }
    if (w.updatedAt === base.updatedAt && w.learningStatus === base.learningStatus && w.isFavorite === base.isFavorite) {
      continue;
    }
    const diff: Partial<VocabularyEntry> = {};
    let changed = false;
    for (const key of MUTABLE_DELTA_KEYS) {
      const val = w[key];
      const baseVal = base[key];
      if (JSON.stringify(val) !== JSON.stringify(baseVal)) {
        (diff as Record<string, unknown>)[key] = val;
        changed = true;
      }
    }
    if (changed) {
      deltasById[w.id] = diff;
    }
  }

  const deletedIds: string[] = [];
  if (!state.useEmptySeed) {
    for (const s of seed) {
      if (!presentIds.has(s.id)) {
        deletedIds.push(s.id);
      }
    }
  }

  return {
    schemaVersion: 3,
    useEmptySeed: Boolean(state.useEmptySeed),
    deltasById,
    customWords,
    deletedIds,
    reviewLogs: state.reviewLogs,
    sessions: state.sessions,
    profile: state.profile,
    settings: { ...state.settings, preferredAccent: 'us' },
  };
}

export function hydrateCompactPayload(payload: CompactPersistedPayload): AppPersistedState {
  const deletedSet = new Set(payload.deletedIds ?? []);
  const deltas = payload.deltasById ?? {};

  const baseWords = payload.useEmptySeed
    ? []
    : getSeedWords()
        .filter((w) => !deletedSet.has(w.id))
        .map((w) => {
          const delta = deltas[w.id];
          return delta ? { ...w, ...delta, collectionIds: ['all'] } : w;
        });

  const existingIds = new Set(baseWords.map((w) => w.id));
  const custom = (payload.customWords ?? []).filter((w) => !existingIds.has(w.id));

  return {
    schemaVersion: 3,
    useEmptySeed: Boolean(payload.useEmptySeed),
    words: [...custom, ...baseWords],
    collections: SEED_COLLECTIONS,
    reviewLogs: Array.isArray(payload.reviewLogs) ? payload.reviewLogs : [],
    sessions: Array.isArray(payload.sessions) ? payload.sessions : [],
    profile: { ...DEFAULT_PROFILE, ...(payload.profile ?? {}) },
    settings: { ...DEFAULT_SETTINGS, ...(payload.settings ?? {}), preferredAccent: 'us' },
  };
}

export function createInitialState(withSampleWords = true): AppPersistedState {
  return {
    schemaVersion: 3,
    useEmptySeed: !withSampleWords,
    words: withSampleWords ? getSeedWords().map((w) => ({ ...w })) : [],
    collections: SEED_COLLECTIONS,
    reviewLogs: [],
    sessions: [],
    profile: { ...DEFAULT_PROFILE },
    settings: { ...DEFAULT_SETTINGS },
  };
}

function openIndexedDB(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function migrateLegacyState(legacy: Partial<AppPersistedState | CompactPersistedPayload>): AppPersistedState {
  // Complete replacement: preserve profile & settings while discarding all old vocabulary entries
  // and any stale review logs referencing old word IDs.
  const seed = getSeedWords().map((w) => ({ ...w }));
  const validIds = new Set(seed.map((w) => w.id));
  const preservedLogs = Array.isArray(legacy.reviewLogs)
    ? legacy.reviewLogs.filter((l) => validIds.has(l.wordId))
    : [];

  return {
    schemaVersion: 3,
    useEmptySeed: false,
    words: seed,
    collections: SEED_COLLECTIONS,
    reviewLogs: preservedLogs,
    sessions: Array.isArray(legacy.sessions) ? legacy.sessions : [],
    profile: { ...DEFAULT_PROFILE, ...(legacy.profile ?? {}) },
    settings: { ...DEFAULT_SETTINGS, ...(legacy.settings ?? {}), preferredAccent: 'us' },
  };
}

export async function loadAppState(): Promise<AppPersistedState> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as CompactPersistedPayload;
      if (parsed && parsed.schemaVersion === 3) {
        return hydrateCompactPayload(parsed);
      }
    }
  } catch {
    // Fallback to IndexedDB or previous schema
  }

  try {
    const db = await openIndexedDB();
    if (db) {
      const data = await new Promise<CompactPersistedPayload | AppPersistedState | null>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const getReq = store.get(STORAGE_KEY);
        getReq.onsuccess = () => {
          if (getReq.result) {
            resolve(getReq.result as CompactPersistedPayload);
            return;
          }
          const prevReq = store.get(PREV_STORAGE_KEY);
          prevReq.onsuccess = () => {
            if (prevReq.result) {
              resolve(prevReq.result as CompactPersistedPayload);
              return;
            }
            const legacyReq = store.get(LEGACY_KEY);
            legacyReq.onsuccess = () => resolve((legacyReq.result as AppPersistedState) ?? null);
            legacyReq.onerror = () => resolve(null);
          };
          prevReq.onerror = () => resolve(null);
        };
        getReq.onerror = () => resolve(null);
      });
      db.close();
      if (data) {
        if ('deltasById' in data && data.schemaVersion === 3) {
          return hydrateCompactPayload(data);
        }
        return migrateLegacyState(data);
      }
    }
  } catch {
    // Fallback to previous/legacy localStorage
  }

  for (const key of [PREV_STORAGE_KEY, LEGACY_KEY]) {
    try {
      const prevRaw = localStorage.getItem(key);
      if (prevRaw) {
        const parsed = JSON.parse(prevRaw) as CompactPersistedPayload | AppPersistedState;
        if (parsed && typeof parsed === 'object') {
          return migrateLegacyState(parsed);
        }
      }
    } catch {
      // Ignore parse corruption
    }
  }

  return createInitialState(true);
}

export async function saveAppState(state: AppPersistedState): Promise<void> {
  const compact = extractCompactPayload(state);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
  } catch {
    // Ignore quota errors
  }

  try {
    const db = await openIndexedDB();
    if (db) {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(compact, STORAGE_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
      db.close();
    }
  } catch {
    // IndexedDB fallback handled above
  }
}

export function calculateLevelFromXP(xp: number): { level: number; currentLevelXp: number; nextLevelXp: number; percent: number } {
  const xpPerLevel = 150;
  const level = Math.floor(xp / xpPerLevel) + 1;
  const currentLevelXp = xp % xpPerLevel;
  const percent = Math.round((currentLevelXp / xpPerLevel) * 100);
  return { level, currentLevelXp, nextLevelXp: xpPerLevel, percent };
}
