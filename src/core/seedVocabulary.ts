import rawVocab10k from './data/vocab10k.json';
import { hydrateSeedWord, SEED_PART_1 } from './seedVocabularyPart1';
import { SEED_PART_2 } from './seedVocabularyPart2';
import { SEED_PART_3 } from './seedVocabularyPart3';
import type { CEFRLevel, PartOfSpeech, VocabularyEntry } from './types';

type RawTuple = [
  englishWord: string,
  persianMeaning: string,
  altJoinedByPipe: string,
  ipaUS: string,
  posShort: string,
  cefr: string,
  difficulty: number
];

const BASE_TIME = '2026-01-01T00:00:00.000Z';

// Keep learner corpus family-friendly while staying well above 10,500 entries
const BLOCKED_WORDS = new Set([
  'fuck',
  'fucking',
  'fucked',
  'fucker',
  'motherfucker',
  'shit',
  'bullshit',
  'shitting',
  'bitch',
  'bitches',
  'ass',
  'asshole',
  'dick',
  'cock',
  'pussy',
  'whore',
  'slut',
  'cunt',
  'bastard',
]);

function mapShortPos(shortPos: string): PartOfSpeech {
  switch (shortPos) {
    case 'v':
      return 'verb';
    case 'adj':
      return 'adjective';
    case 'adv':
      return 'adverb';
    case 'prep':
      return 'preposition';
    case 'conj':
      return 'conjunction';
    case 'phr':
      return 'phrasal_verb';
    default:
      return 'noun';
  }
}

function normalizeCefr(cefr: string): CEFRLevel {
  if (cefr === 'A1' || cefr === 'A2' || cefr === 'B1' || cefr === 'B2' || cefr === 'C1' || cefr === 'C2') {
    return cefr;
  }
  return 'B1';
}

function clampDiff(d: number): 1 | 2 | 3 | 4 | 5 {
  if (d <= 1) return 1;
  if (d === 2) return 2;
  if (d === 3) return 3;
  if (d === 4) return 4;
  return 5;
}

const cleanedPart3 = SEED_PART_3.map((item) =>
  item.id === 'w_078'
    ? {
        ...item,
        en: 'Landmark',
        fa: 'نقطه عطف / بنای شاخص',
        altFa: ['نشانه تاریخی', 'رویداد سرنوشت‌ساز'],
        def: 'An object or feature of a landscape or town that is easily seen and recognized, or an important turning point.',
        ipa: '/ˈlænd.mɑːrk/',
        exEn: 'The Golden Gate Bridge is an iconic American landmark.',
        exFa: 'پل گلدن گیت یک بنای شاخص و نمادین در آمریکا است.',
        syn: ['monument', 'milestone', 'beacon'],
        col: ['famous landmark', 'landmark decision', 'historic landmark'],
        mistake: 'Can mean both a famous physical monument and a historic milestone.',
        note: 'Great word for travel descriptions and history essays.',
      }
    : item
);

function cleanPersianMeaning(text: string): string {
  return text
    .replace(/\u200c+/g, '\u200c')
    .replace(/^(?:vi\.|vt\.|vi&\.|adj:|n\.|v\.)\s*/i, '')
    .trim();
}

export function createSeedVocabulary(): VocabularyEntry[] {
  const seen = new Set<string>();
  const result: VocabularyEntry[] = [];

  // 1. Curated 110 flagship words with full examples, collocations, and visuals (assigned to unified lexicon)
  for (const rawItem of [...SEED_PART_1, ...SEED_PART_2, ...cleanedPart3]) {
    const key = rawItem.en.trim().toLowerCase();
    if (!key || seen.has(key) || BLOCKED_WORDS.has(key)) continue;
    seen.add(key);
    const hydrated = hydrateSeedWord(rawItem);
    hydrated.collectionIds = ['all'];
    hydrated.topic = 'all';
    result.push(hydrated);
  }

  // 2. Hydrate 10,500+ offline American English words ranked by natural frequency
  const tuples = rawVocab10k as RawTuple[];
  for (let i = 0; i < tuples.length; i += 1) {
    const tuple = tuples[i];
    const en = (tuple[0] ?? '').trim();
    const key = en.toLowerCase();
    if (!en || seen.has(key) || BLOCKED_WORDS.has(key)) continue;
    const fa = cleanPersianMeaning(tuple[1] ?? '');
    if (!fa) continue;

    seen.add(key);
    const altRaw = (tuple[2] ?? '')
      .split('|')
      .map((s) => cleanPersianMeaning(s))
      .filter((s) => s.length > 0 && s !== fa)
      .slice(0, 3);
    const cefrLevel = normalizeCefr(tuple[5]);
    const diff = clampDiff(Number(tuple[6] ?? 2));
    const ipa = (tuple[3] ?? '').trim();
    const pos = mapShortPos(tuple[4]);

    result.push({
      id: `v10k_${String(i + 1).padStart(5, '0')}`,
      englishWord: en,
      persianMeaning: fa,
      alternativePersianMeanings: altRaw,
      englishDefinition: '',
      ipaPronunciation: ipa,
      partOfSpeech: pos,
      cefrLevel,
      difficulty: diff,
      examples: [],
      synonyms: [],
      antonyms: [],
      collocations: [],
      phrasalExpressions: [],
      wordFamily: [],
      commonMistakes: '',
      usageNotes: '',
      tags: ['american-english', 'offline'],
      topic: 'all',
      collectionIds: ['all'],
      frequencyLevel:
        cefrLevel === 'A1' || cefrLevel === 'A2'
          ? 'high'
          : cefrLevel === 'B1' || cefrLevel === 'B2'
          ? 'medium'
          : 'academic',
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
      createdAt: BASE_TIME,
      updatedAt: BASE_TIME,
      syncState: 'local',
    });
  }

  return result;
}
