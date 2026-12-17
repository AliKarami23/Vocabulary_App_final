import * as SQLite from 'expo-sqlite';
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
import { MIGRATIONS_V1, SCHEMA_VERSION } from './schema';

const DB_NAME = 'luminalex_v2.db';

export const DEFAULT_MOBILE_PROFILE: UserProfile = {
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

export const DEFAULT_MOBILE_SETTINGS: AppSettings = {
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

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await db.execAsync(MIGRATIONS_V1);

      const mig = await db.getFirstAsync<{ version: number }>(
        'SELECT version FROM schema_migrations WHERE version = ?',
        [SCHEMA_VERSION]
      );
      if (!mig) {
        await db.runAsync(
          'INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)',
          [SCHEMA_VERSION, new Date().toISOString()]
        );
        for (const col of SEED_COLLECTIONS) {
          await upsertCollection(db, col);
        }
      }
      return db;
    })();
  }
  return dbPromise;
}

export async function upsertCollection(db: SQLite.SQLiteDatabase, col: VocabularyCollection): Promise<void> {
  await db.runAsync(
    `INSERT OR REPLACE INTO collections (
      id, title_en, title_fa, description_en, description_fa, category_type,
      parent_category, tags_json, icon_key, image_url, accent_color, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      col.id,
      col.titleEn,
      col.titleFa,
      col.descriptionEn,
      col.descriptionFa,
      col.categoryType,
      col.parentCategory ?? null,
      JSON.stringify(col.tags),
      col.iconKey,
      col.imageUrl ?? null,
      col.accentColor,
      col.createdAt,
      col.updatedAt,
    ]
  );
}

export async function upsertWord(db: SQLite.SQLiteDatabase, w: VocabularyEntry): Promise<void> {
  await db.runAsync(
    `INSERT OR REPLACE INTO vocabulary (
      id, english_word, persian_meaning, alt_persian_json, english_definition,
      ipa_pronunciation, british_audio_url, american_audio_url, part_of_speech,
      cefr_level, difficulty, examples_json, synonyms_json, antonyms_json,
      collocations_json, phrasal_json, word_family_json, common_mistakes,
      usage_notes, tags_json, topic, collection_ids_json, frequency_level,
      is_favorite, personal_notes, learning_status, stability, difficulty_score,
      elapsed_days, repetition_interval, lapses, next_review_date,
      last_reviewed_date, total_review_count, successful_review_count,
      created_at, updated_at, sync_state
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      w.id,
      w.englishWord,
      w.persianMeaning,
      JSON.stringify(w.alternativePersianMeanings),
      w.englishDefinition,
      w.ipaPronunciation,
      w.britishAudioUrl ?? null,
      w.americanAudioUrl ?? null,
      w.partOfSpeech,
      w.cefrLevel,
      w.difficulty,
      JSON.stringify(w.examples),
      JSON.stringify(w.synonyms),
      JSON.stringify(w.antonyms),
      JSON.stringify(w.collocations),
      JSON.stringify(w.phrasalExpressions),
      JSON.stringify(w.wordFamily),
      w.commonMistakes,
      w.usageNotes,
      JSON.stringify(w.tags),
      w.topic,
      JSON.stringify(w.collectionIds),
      w.frequencyLevel,
      w.isFavorite ? 1 : 0,
      w.personalNotes,
      w.learningStatus,
      w.stability,
      w.difficultyScore,
      w.elapsedDays,
      w.repetitionInterval,
      w.lapses,
      w.nextReviewDate,
      w.lastReviewedDate,
      w.totalReviewCount,
      w.successfulReviewCount,
      w.createdAt,
      w.updatedAt,
      w.syncState ?? 'local',
    ]
  );
}

function rowToWord(r: Record<string, unknown>): VocabularyEntry {
  return {
    id: String(r.id),
    englishWord: String(r.english_word),
    persianMeaning: String(r.persian_meaning),
    alternativePersianMeanings: JSON.parse(String(r.alt_persian_json || '[]')),
    englishDefinition: String(r.english_definition || ''),
    ipaPronunciation: String(r.ipa_pronunciation || ''),
    britishAudioUrl: r.british_audio_url ? String(r.british_audio_url) : undefined,
    americanAudioUrl: r.american_audio_url ? String(r.american_audio_url) : undefined,
    partOfSpeech: r.part_of_speech as VocabularyEntry['partOfSpeech'],
    cefrLevel: r.cefr_level as VocabularyEntry['cefrLevel'],
    difficulty: Number(r.difficulty || 2) as VocabularyEntry['difficulty'],
    examples: JSON.parse(String(r.examples_json || '[]')),
    synonyms: JSON.parse(String(r.synonyms_json || '[]')),
    antonyms: JSON.parse(String(r.antonyms_json || '[]')),
    collocations: JSON.parse(String(r.collocations_json || '[]')),
    phrasalExpressions: JSON.parse(String(r.phrasal_json || '[]')),
    wordFamily: JSON.parse(String(r.word_family_json || '[]')),
    commonMistakes: String(r.common_mistakes || ''),
    usageNotes: String(r.usage_notes || ''),
    tags: JSON.parse(String(r.tags_json || '[]')),
    topic: String(r.topic || 'american_english'),
    collectionIds: JSON.parse(String(r.collection_ids_json || '["all"]')),
    frequencyLevel: (r.frequency_level || 'medium') as VocabularyEntry['frequencyLevel'],
    isFavorite: Number(r.is_favorite) === 1,
    personalNotes: String(r.personal_notes || ''),
    learningStatus: String(r.learning_status || 'NEW') as VocabularyEntry['learningStatus'],
    stability: Number(r.stability || 0.5),
    difficultyScore: Number(r.difficulty_score || 5.0),
    elapsedDays: Number(r.elapsed_days || 0),
    repetitionInterval: Number(r.repetition_interval || 0),
    lapses: Number(r.lapses || 0),
    nextReviewDate: r.next_review_date ? String(r.next_review_date) : null,
    lastReviewedDate: r.last_reviewed_date ? String(r.last_reviewed_date) : null,
    totalReviewCount: Number(r.total_review_count || 0),
    successfulReviewCount: Number(r.successful_review_count || 0),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
    syncState: String(r.sync_state || 'local') as VocabularyEntry['syncState'],
  };
}

export async function loadAllMobileData(): Promise<{
  words: VocabularyEntry[];
  collections: VocabularyCollection[];
  reviewLogs: ReviewLog[];
  sessions: LearningSessionSummary[];
  profile: UserProfile;
  settings: AppSettings;
}> {
  const db = await getDb();

  const wordRows = await db.getAllAsync<Record<string, unknown>>('SELECT * FROM vocabulary ORDER BY created_at DESC');
  const storedWords = wordRows.map(rowToWord);

  const deletedRow = await db.getFirstAsync<{ value_json: string }>(
    'SELECT value_json FROM app_kv WHERE key = ?',
    ['deleted_ids']
  );
  const deletedIds = new Set<string>(deletedRow ? JSON.parse(deletedRow.value_json) : []);

  const emptyRow = await db.getFirstAsync<{ value_json: string }>(
    'SELECT value_json FROM app_kv WHERE key = ?',
    ['use_empty_seed']
  );
  const useEmptySeed = emptyRow ? Boolean(JSON.parse(emptyRow.value_json)) : false;

  const wordMap = new Map<string, VocabularyEntry>();
  if (!useEmptySeed) {
    for (const seed of createSeedVocabulary()) {
      if (!deletedIds.has(seed.id)) {
        wordMap.set(seed.id, seed);
      }
    }
  }
  for (const w of storedWords) {
    if (!deletedIds.has(w.id)) {
      wordMap.set(w.id, w);
    }
  }

  const logRows = await db.getAllAsync<Record<string, unknown>>('SELECT * FROM review_logs ORDER BY reviewed_at ASC');
  const reviewLogs: ReviewLog[] = logRows.map((l) => ({
    id: String(l.id),
    wordId: String(l.word_id),
    mode: String(l.mode) as ReviewLog['mode'],
    grade: String(l.grade) as ReviewLog['grade'],
    wasCorrect: Number(l.was_correct) === 1,
    responseTimeMs: Number(l.response_time_ms),
    previousStatus: String(l.previous_status) as ReviewLog['previousStatus'],
    newStatus: String(l.new_status) as ReviewLog['newStatus'],
    scheduledDays: Number(l.scheduled_days),
    reviewedAt: String(l.reviewed_at),
  }));

  const sessRows = await db.getAllAsync<Record<string, unknown>>('SELECT * FROM learning_sessions');
  const sessions: LearningSessionSummary[] = sessRows.map((s) => ({
    id: String(s.id),
    mode: String(s.mode) as LearningModeIdSafe,
    collectionId: s.collection_id ? String(s.collection_id) : undefined,
    totalItems: Number(s.total_items),
    correctCount: Number(s.correct_count),
    xpEarned: Number(s.xp_earned),
    durationSec: Number(s.duration_sec),
    completedAt: String(s.completed_at),
  }));

  const profRow = await db.getFirstAsync<{ value_json: string }>('SELECT value_json FROM app_kv WHERE key = ?', ['profile']);
  const setRow = await db.getFirstAsync<{ value_json: string }>('SELECT value_json FROM app_kv WHERE key = ?', ['settings']);

  const loadedSettings: AppSettings = setRow
    ? { ...DEFAULT_MOBILE_SETTINGS, ...JSON.parse(setRow.value_json), preferredAccent: 'us' }
    : DEFAULT_MOBILE_SETTINGS;

  return {
    words: Array.from(wordMap.values()),
    collections: [...SEED_COLLECTIONS],
    reviewLogs,
    sessions,
    profile: profRow ? { ...DEFAULT_MOBILE_PROFILE, ...JSON.parse(profRow.value_json) } : DEFAULT_MOBILE_PROFILE,
    settings: loadedSettings,
  };
}

type LearningModeIdSafe = LearningSessionSummary['mode'];

export async function insertReviewLog(log: ReviewLog): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO review_logs (id, word_id, mode, grade, was_correct, response_time_ms, previous_status, new_status, scheduled_days, reviewed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      log.id,
      log.wordId,
      log.mode,
      log.grade,
      log.wasCorrect ? 1 : 0,
      log.responseTimeMs,
      log.previousStatus,
      log.newStatus,
      log.scheduledDays,
      log.reviewedAt,
    ]
  );
}

export async function saveKV(
  key: 'profile' | 'settings' | 'deleted_ids' | 'use_empty_seed',
  value: unknown
): Promise<void> {
  const db = await getDb();
  await db.runAsync('INSERT OR REPLACE INTO app_kv (key, value_json) VALUES (?, ?)', [key, JSON.stringify(value)]);
}

export async function deleteWordById(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM vocabulary WHERE id = ?', [id]);
  const deletedRow = await db.getFirstAsync<{ value_json: string }>(
    'SELECT value_json FROM app_kv WHERE key = ?',
    ['deleted_ids']
  );
  const existing = deletedRow ? (JSON.parse(deletedRow.value_json) as string[]) : [];
  if (!existing.includes(id)) {
    existing.push(id);
    await saveKV('deleted_ids', existing);
  }
}

export async function deleteCollectionById(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM collections WHERE id = ?', [id]);
}

export async function resetAllMobileProgress(): Promise<void> {
  const db = await getDb();
  await db.execAsync('DELETE FROM review_logs; DELETE FROM learning_sessions; DELETE FROM vocabulary;');
  await saveKV('deleted_ids', []);
  await saveKV('use_empty_seed', false);
}
