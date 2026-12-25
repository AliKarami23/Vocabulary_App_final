import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedVocabulary } from './seedVocabulary';
import { SEED_COLLECTIONS } from './seedCollections';
import { scheduleNextReview, isWordDue, buildStudyQueue, getUpcomingWorkload } from './fsrs';
import { buildQuizQuestions, checkTextAnswer, maskWordInSentence, calculateSessionXP } from './quizEngine';
import { searchVocabulary } from './searchEngine';
import { computeStatistics } from './statsEngine';
import { exportVocabularyToCSV, exportVocabularyToJSON, importVocabularyFromText, isDuplicateEnglishWord } from './importExport';
import type { ReviewLog } from './types';

import { createInitialState, extractCompactPayload, hydrateCompactPayload, migrateLegacyState } from '../services/storage';
import {
  buildOnlineAudioCandidates,
  bytesToBase64,
  GOOGLE_TTS_HOST,
  OXFORD_HOST,
  parsePcm16Wav,
  resamplePcmChannel,
  resolveSpeechEngine,
  selectAmericanEnglishVoice,
  SILENT_MP3_DATA_URI,
  YOUDAO_HOST,
} from '../services/audioService';

test('seed dataset completely replaces old vocabulary with exactly 2,000 unique enriched words', () => {
  const words = createSeedVocabulary();
  assert.equal(words.length, 2000, `Expected exactly 2000 words, got ${words.length}`);
  assert.equal(SEED_COLLECTIONS.length, 1);
  assert.equal(SEED_COLLECTIONS[0].id, 'all');

  const uniqueLower = new Set(words.map((w) => w.englishWord.toLowerCase()));
  assert.equal(uniqueLower.size, 2000, 'Seed vocabulary must contain 2,000 unique English words');

  // Verify sequential original IDs 1..2000
  for (let i = 0; i < words.length; i += 1) {
    assert.equal(words[i].id, String(i + 1), `Expected sequential ID ${i + 1}, got ${words[i].id}`);
    assert.ok(words[i].persianMeaning.length > 0, `Missing Persian meaning for ${words[i].englishWord}`);
    assert.ok(/^\/.+\/$/.test(words[i].ipaPronunciation), `Missing/invalid US IPA for ${words[i].englishWord}: ${words[i].ipaPronunciation}`);
    assert.ok(words[i].examples.length >= 1, `Missing example for ${words[i].englishWord}`);
    assert.ok(words[i].topic.length > 0 && words[i].topic !== 'all', `Missing category for ${words[i].englishWord}`);
    assert.ok(words[i].collectionIds.includes('all'));
  }

  // Confirm old seed entries are gone and new CSV entries are present verbatim
  assert.equal(uniqueLower.has('serendipity'), false);
  assert.equal(uniqueLower.has('resilience'), false);
  assert.equal(words[0].englishWord, 'the');
  assert.equal(words[1999].englishWord, 'portions');
});

test('migration from legacy v2 discards old vocabulary while preserving profile and settings', () => {
  const migrated = migrateLegacyState({
    schemaVersion: 2,
    profile: {
      name: 'Ali Test',
      level: 4,
      xp: 450,
      proficiencyLevel: 'B2',
      learningGoal: 'daily',
      onboardingCompleted: true,
      isGuest: true,
    },
    settings: {
      interfaceLanguage: 'fa',
      learningDirection: 'en_to_fa',
      theme: 'dark',
      preferredAccent: 'us',
      speechRate: 0.9,
      dailyNewWordGoal: 30,
      dailyReviewGoal: 50,
      preferredLearningMode: 'classic_flashcard',
      flashcard3DEnabled: true,
      soundEffectsEnabled: true,
      hapticFeedbackEnabled: true,
      gamificationEnabled: true,
      notificationsEnabled: false,
      reminderTime: '09:00',
      reminderCategories: { dailyGoal: true, dueReviews: true, streakReminder: true },
      fontSizeScale: 'standard',
      highContrastMode: false,
      cloudSyncEnabled: false,
    },
    reviewLogs: [
      {
        id: 'old_log',
        wordId: 'v10k_00001',
        mode: 'classic_flashcard',
        grade: 'good',
        wasCorrect: true,
        responseTimeMs: 1200,
        previousStatus: 'NEW',
        newStatus: 'REVIEW',
        scheduledDays: 3,
        reviewedAt: '2026-12-01T10:00:00.000Z',
      },
    ],
  });

  assert.equal(migrated.schemaVersion, 3);
  assert.equal(migrated.words.length, 2000);
  assert.equal(migrated.profile.name, 'Ali Test');
  assert.equal(migrated.settings.dailyNewWordGoal, 30);
  assert.equal(migrated.reviewLogs.length, 0);
  assert.equal(migrated.words.some((w) => w.id.startsWith('v10k_')), false);
});

test('compact delta persistence preserves edits and custom words cleanly in minimal bytes', () => {
  const initial = createInitialState(true);
  initial.words[0] = {
    ...initial.words[0],
    isFavorite: !initial.words[0].isFavorite,
    learningStatus: 'MASTERED',
    totalReviewCount: 5,
    updatedAt: '2026-12-16T12:00:00.000Z',
  };
  const compact = extractCompactPayload(initial);
  const serialized = JSON.stringify(compact);
  assert.ok(serialized.length < 50_000, `Compact payload too large: ${serialized.length}`);

  const rehydrated = hydrateCompactPayload(JSON.parse(serialized));
  assert.equal(rehydrated.words.length, initial.words.length);
  assert.equal(rehydrated.words[0].learningStatus, 'MASTERED');
  assert.equal(rehydrated.words[0].totalReviewCount, 5);
});

test('FSRS schedules easy recall further out than again/hard and promotes to MASTERED', () => {
  const words = createSeedVocabulary();
  const base = words[0];
  const now = new Date('2026-12-01T10:00:00.000Z');

  const againRes = scheduleNextReview(base, 'again', now);
  const hardRes = scheduleNextReview(base, 'hard', now);
  const easyRes = scheduleNextReview(base, 'easy', now);

  assert.equal(againRes.learningStatus, 'LEARNING');
  assert.equal(againRes.lapses, 1);
  assert.ok(easyRes.repetitionInterval > hardRes.repetitionInterval);

  // Repeated successful reviews eventually promote to MASTERED
  let current = {
    ...base,
    ...easyRes,
    lastReviewedDate: now.toISOString(),
    totalReviewCount: 1,
    successfulReviewCount: 1,
  };
  for (let i = 0; i < 3; i += 1) {
    const nextNow = new Date(current.nextReviewDate!);
    const next = scheduleNextReview(current, 'easy', nextNow);
    current = {
      ...current,
      ...next,
      lastReviewedDate: nextNow.toISOString(),
      totalReviewCount: current.totalReviewCount + 1,
      successfulReviewCount: current.successfulReviewCount + 1,
    };
  }
  assert.equal(current.learningStatus, 'MASTERED');
  assert.ok(current.repetitionInterval >= 21);
});

test('Study queue respects daily limits and suspended state', () => {
  const words = createSeedVocabulary();
  const now = new Date('2026-12-10T10:00:00.000Z');
  words[0].learningStatus = 'REVIEW';
  words[0].nextReviewDate = '2026-12-09T10:00:00.000Z';
  words[1].learningStatus = 'SUSPENDED';
  words[1].nextReviewDate = '2026-12-09T10:00:00.000Z';

  assert.equal(isWordDue(words[0], now), true);
  assert.equal(isWordDue(words[1], now), false);

  const queue = buildStudyQueue(words, 5, 10, 0, 0, 'ALL', now);
  assert.equal(queue.dueWords.length, 1);
  assert.equal(queue.newWords.length, 5);
  assert.equal(queue.combined.length, 6);

  const forecast = getUpcomingWorkload(words, 7, now);
  assert.equal(forecast.length, 7);
  assert.equal(forecast[0].count, 1);
});

test('Quiz engine handles multiple choice, fill blank, spelling check, and XP', () => {
  const words = createSeedVocabulary();
  const targets = words.slice(0, 5);

  const mc = buildQuizQuestions(targets, words, 'multiple_choice');
  assert.equal(mc.length, 5);
  assert.equal(mc[0].options?.length, 4);
  assert.ok(mc[0].options?.includes(targets[0].persianMeaning));

  const masked = maskWordInSentence('Clear education opens opportunities.', 'education');
  assert.ok(masked.includes('________'));

  assert.equal(checkTextAnswer('  education ', 'education'), true);
  assert.equal(checkTextAnswer('educatio', 'education'), false);
  assert.ok(calculateSessionXP(5, 5, 'mixed_review') > calculateSessionXP(3, 5, 'multiple_choice'));
});

test('Search engine matches Persian, English, synonyms, POS filters, and categories', () => {
  const words = createSeedVocabulary();
  const resEn = searchVocabulary(words, {
    query: 'education',
    cefrLevel: 'ALL',
    partOfSpeech: 'ALL',
    collectionId: 'ALL',
    learningStatus: 'ALL',
    favoritesOnly: false,
    difficulty: 'ALL',
  });
  assert.equal(resEn[0]?.englishWord, 'education');

  const resFa = searchVocabulary(words, {
    query: 'فرصت',
    cefrLevel: 'ALL',
    partOfSpeech: 'ALL',
    collectionId: 'ALL',
    learningStatus: 'ALL',
    favoritesOnly: false,
    difficulty: 'ALL',
  });
  assert.ok(resFa.some((w) => w.englishWord === 'opportunity'));

  const modalVerbs = searchVocabulary(words, {
    query: '',
    cefrLevel: 'ALL',
    partOfSpeech: 'modal_verb',
    collectionId: 'ALL',
    learningStatus: 'ALL',
    favoritesOnly: false,
    difficulty: 'ALL',
  });
  assert.ok(modalVerbs.length >= 5);
});

test('Import/export validates input, detects duplicates, and preserves existing words', () => {
  const words = createSeedVocabulary().slice(0, 5);
  assert.ok(isDuplicateEnglishWord('THE', words));

  const jsonExport = exportVocabularyToJSON(words);
  const csvExport = exportVocabularyToCSV(words);
  assert.ok(csvExport.includes('the'));

  const dupResult = importVocabularyFromText(jsonExport, words);
  assert.equal(dupResult.added.length, 0);
  assert.equal(dupResult.duplicatesSkipped.length, 5);

  const badCsv = importVocabularyFromText('englishWord,persianMeaning', words);
  assert.ok(badCsv.errors.length > 0);

  const validCsv = importVocabularyFromText('englishWord,persianMeaning,ipaPronunciation\nEuphoria,سرخوشی شدید,/juːˈfɔː.ri.ə/', words);
  assert.equal(validCsv.added.length, 1);
  assert.equal(validCsv.added[0].englishWord, 'Euphoria');
});

test('Statistics engine computes accurate totals, streaks, and accuracy from logs', () => {
  const words = createSeedVocabulary().slice(0, 10);
  words[0].learningStatus = 'MASTERED';
  words[1].learningStatus = 'LEARNING';

  const now = new Date('2026-12-16T12:00:00.000Z');
  const yesterday = new Date('2026-12-15T12:00:00.000Z');
  const logs: ReviewLog[] = [
    {
      id: 'l1',
      wordId: words[0].id,
      mode: 'classic_flashcard',
      grade: 'easy',
      wasCorrect: true,
      responseTimeMs: 2500,
      previousStatus: 'NEW',
      newStatus: 'REVIEW',
      scheduledDays: 5,
      reviewedAt: yesterday.toISOString(),
    },
    {
      id: 'l2',
      wordId: words[1].id,
      mode: 'multiple_choice',
      grade: 'again',
      wasCorrect: false,
      responseTimeMs: 4000,
      previousStatus: 'LEARNING',
      newStatus: 'LEARNING',
      scheduledDays: 0.01,
      reviewedAt: now.toISOString(),
    },
  ];

  const stats = computeStatistics(words, SEED_COLLECTIONS, logs, [], 7, now);
  assert.equal(stats.totalWords, 10);
  assert.equal(stats.masteredWords, 1);
  assert.equal(stats.currentStreakDays, 2);
  assert.equal(stats.averageAccuracyPercent, 50);
});

test('Voice selector prefers local en-US voices over remote/network voices and normalizes en_US', () => {
  const voices = [
    { name: 'Google US English', lang: 'en-US', localService: false, voiceURI: 'google-us' },
    { name: 'en-us-x-sfg-network', lang: 'en_US', localService: true, voiceURI: 'en-us-x-sfg-network' },
    { name: 'Samantha', lang: 'en_US', localService: true, voiceURI: 'com.apple.voice.Samantha' },
    { name: 'Daniel', lang: 'en-GB', localService: true, voiceURI: 'com.apple.voice.Daniel' },
  ];
  assert.equal(selectAmericanEnglishVoice(voices, true)?.name, 'Samantha');

  // Remote-only US voice is used when online, skipped when offline, and skipped if excluded
  const remoteOnly = [voices[0], voices[3]];
  assert.equal(selectAmericanEnglishVoice(remoteOnly, true)?.name, 'Google US English');
  assert.equal(selectAmericanEnglishVoice(remoteOnly, false), null);
  assert.equal(selectAmericanEnglishVoice(remoteOnly, true, new Set(['google-us'])), null);

  // Rejects en-GB-only and falls back to non-GB English like en-CA
  assert.equal(selectAmericanEnglishVoice([voices[3]], true), null);
  assert.equal(
    selectAmericanEnglishVoice([{ name: 'Moira', lang: 'en-CA', localService: true }, voices[3]], false)?.name,
    'Moira'
  );
});

test('PCM WAV parser and chunked base64 encoder handle standard 16-bit mono WAV and reject invalid headers', () => {
  const wav = new Uint8Array(44 + 4);
  const view = new DataView(wav.buffer);
  wav.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
  view.setUint32(4, 40, true);
  wav.set([0x57, 0x41, 0x56, 0x45], 8); // WAVE
  wav.set([0x66, 0x6d, 0x74, 0x20], 12); // fmt
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 22050, true);
  view.setUint32(28, 44100, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  wav.set([0x64, 0x61, 0x74, 0x61], 36); // data
  view.setUint32(40, 4, true);
  view.setInt16(44, 16384, true);
  view.setInt16(46, -16384, true);

  const parsed = parsePcm16Wav(wav);
  assert.ok(parsed);
  assert.equal(parsed.channels, 1);
  assert.equal(parsed.sampleRate, 22050);
  assert.equal(parsed.frameCount, 2);
  assert.equal(parsed.channelData[0][0], 0.5);
  assert.equal(parsed.channelData[0][1], -0.5);

  assert.equal(parsePcm16Wav(new Uint8Array([1, 2, 3, 4])), null);

  // Verify base64 encoding across multiple chunks matches Node Buffer
  const big = new Uint8Array(40_000);
  for (let i = 0; i < big.length; i += 1) big[i] = i & 0xff;
  assert.equal(bytesToBase64(big), Buffer.from(big).toString('base64'));
});

test('Speech engine resolver, studio MP3 candidate builder, PCM resampler, and silent MP3 unmute payload are valid', () => {
  // Auto selects studio human MP3 when online, device voice when offline, offline fallback last
  assert.equal(resolveSpeechEngine('auto', true, true, false), 'online-mp3');
  assert.equal(resolveSpeechEngine('auto', false, true, false), 'speech-synthesis');
  assert.equal(resolveSpeechEngine('auto', false, true, true), 'offline-mespeak');
  assert.equal(resolveSpeechEngine('auto', false, false, false), 'offline-mespeak');
  // Explicit overrides
  assert.equal(resolveSpeechEngine('studio', true, true, false), 'online-mp3');
  assert.equal(resolveSpeechEngine('studio', false, true, false), 'speech-synthesis');
  assert.equal(resolveSpeechEngine('device', true, true, false), 'speech-synthesis');
  assert.equal(resolveSpeechEngine('device', true, false, false), 'online-mp3');
  assert.equal(resolveSpeechEngine('device', false, false, false), 'offline-mespeak');
  assert.equal(resolveSpeechEngine('offline', true, true, false), 'offline-mespeak');

  // Single English word -> Oxford studio human MP3 -> Google US TTS -> Youdao US
  const single = buildOnlineAudioCandidates('opportunity');
  assert.deepEqual(
    single.map((c) => c.label),
    ['oxford', 'google', 'youdao']
  );
  assert.equal(
    single[0].url,
    'https://ssl.gstatic.com/dictionary/static/sounds/oxford/opportunity--_us_1.mp3'
  );

  // Multi-word phrase -> skips Oxford, uses Google US TTS -> Youdao US
  const phrase = buildOnlineAudioCandidates('break a leg');
  assert.deepEqual(
    phrase.map((c) => c.label),
    ['google', 'youdao']
  );

  // Cooldown host filtering & known Oxford misses
  const filtered = buildOnlineAudioCandidates(
    'Mordecai',
    new Set([GOOGLE_TTS_HOST]),
    new Set(['mordecai'])
  );
  assert.deepEqual(
    filtered.map((c) => c.host),
    [YOUDAO_HOST]
  );
  assert.equal(
    buildOnlineAudioCandidates('hello', new Set([OXFORD_HOST, GOOGLE_TTS_HOST, YOUDAO_HOST])).length,
    0
  );
  assert.equal(buildOnlineAudioCandidates('   ').length, 0);

  // Linear PCM resampler 22050 -> 44100
  const up = resamplePcmChannel(new Float32Array([0, 1, 0]), 22050, 44100);
  assert.equal(up.length, 6);
  assert.equal(up[0], 0);
  assert.ok(Math.abs(up[1] - 0.5) < 1e-6);
  assert.equal(up[2], 1);

  // Silent MP3 data URI decodes to exact MPEG-1 Layer III frame bytes (0xFF 0xFB)
  assert.ok(SILENT_MP3_DATA_URI.startsWith('data:audio/mpeg;base64,'));
  const raw = Buffer.from(SILENT_MP3_DATA_URI.slice('data:audio/mpeg;base64,'.length), 'base64');
  assert.equal(raw.length, 1149);
  assert.equal(raw[0], 0xff);
  assert.equal(raw[1], 0xfb);
});
