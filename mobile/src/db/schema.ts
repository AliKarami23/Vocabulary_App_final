export const SCHEMA_VERSION = 1;

export const MIGRATIONS_V1 = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS collections (
  id TEXT PRIMARY KEY,
  title_en TEXT NOT NULL,
  title_fa TEXT NOT NULL,
  description_en TEXT NOT NULL,
  description_fa TEXT NOT NULL,
  category_type TEXT NOT NULL,
  parent_category TEXT,
  tags_json TEXT NOT NULL,
  icon_key TEXT NOT NULL,
  image_url TEXT,
  accent_color TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vocabulary (
  id TEXT PRIMARY KEY,
  english_word TEXT NOT NULL,
  persian_meaning TEXT NOT NULL,
  alt_persian_json TEXT NOT NULL,
  english_definition TEXT NOT NULL,
  ipa_pronunciation TEXT NOT NULL,
  british_audio_url TEXT,
  american_audio_url TEXT,
  part_of_speech TEXT NOT NULL,
  cefr_level TEXT NOT NULL,
  difficulty INTEGER NOT NULL,
  examples_json TEXT NOT NULL,
  synonyms_json TEXT NOT NULL,
  antonyms_json TEXT NOT NULL,
  collocations_json TEXT NOT NULL,
  phrasal_json TEXT NOT NULL,
  word_family_json TEXT NOT NULL,
  common_mistakes TEXT NOT NULL,
  usage_notes TEXT NOT NULL,
  tags_json TEXT NOT NULL,
  topic TEXT NOT NULL,
  collection_ids_json TEXT NOT NULL,
  frequency_level TEXT NOT NULL,
  is_favorite INTEGER NOT NULL DEFAULT 0,
  personal_notes TEXT NOT NULL DEFAULT '',
  learning_status TEXT NOT NULL DEFAULT 'NEW',
  stability REAL NOT NULL DEFAULT 0.5,
  difficulty_score REAL NOT NULL DEFAULT 5.0,
  elapsed_days REAL NOT NULL DEFAULT 0,
  repetition_interval REAL NOT NULL DEFAULT 0,
  lapses INTEGER NOT NULL DEFAULT 0,
  next_review_date TEXT,
  last_reviewed_date TEXT,
  total_review_count INTEGER NOT NULL DEFAULT 0,
  successful_review_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  sync_state TEXT NOT NULL DEFAULT 'local'
);

CREATE INDEX IF NOT EXISTS idx_vocab_english ON vocabulary(english_word);
CREATE INDEX IF NOT EXISTS idx_vocab_cefr ON vocabulary(cefr_level);
CREATE INDEX IF NOT EXISTS idx_vocab_status ON vocabulary(learning_status);
CREATE INDEX IF NOT EXISTS idx_vocab_next_review ON vocabulary(next_review_date);
CREATE INDEX IF NOT EXISTS idx_vocab_fav ON vocabulary(is_favorite);

CREATE TABLE IF NOT EXISTS review_logs (
  id TEXT PRIMARY KEY,
  word_id TEXT NOT NULL,
  mode TEXT NOT NULL,
  grade TEXT NOT NULL,
  was_correct INTEGER NOT NULL,
  response_time_ms INTEGER NOT NULL,
  previous_status TEXT NOT NULL,
  new_status TEXT NOT NULL,
  scheduled_days REAL NOT NULL,
  reviewed_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_logs_word ON review_logs(word_id);
CREATE INDEX IF NOT EXISTS idx_logs_date ON review_logs(reviewed_at);

CREATE TABLE IF NOT EXISTS learning_sessions (
  id TEXT PRIMARY KEY,
  mode TEXT NOT NULL,
  collection_id TEXT,
  total_items INTEGER NOT NULL,
  correct_count INTEGER NOT NULL,
  xp_earned INTEGER NOT NULL,
  duration_sec INTEGER NOT NULL,
  completed_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_kv (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL
);
`;
