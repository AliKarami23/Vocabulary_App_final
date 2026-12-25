import rawVocab2000 from './data/vocab2000.json';
import type { CEFRLevel, PartOfSpeech, VocabularyEntry } from './types';

interface RawVocab2000Row {
  id: number;
  word: string;
  frequency_rank: number;
  frequency_count_in_reference: number;
  cefr_hint: string;
  persian_meaning: string;
  additional_persian_meanings: string[];
  part_of_speech: PartOfSpeech;
  ipa_us: string;
  example_en: string;
  example_fa: string;
  synonyms: string[];
  antonyms: string[];
  word_family: string[];
  category: string;
  cefr_level: CEFRLevel;
}

const BASE_TIME = '2026-01-01T00:00:00.000Z';

function cefrToDifficulty(level: CEFRLevel): 1 | 2 | 3 | 4 | 5 {
  switch (level) {
    case 'A1':
      return 1;
    case 'A2':
      return 2;
    case 'B1':
      return 3;
    case 'B2':
      return 4;
    case 'C1':
    case 'C2':
      return 5;
  }
}

export function createSeedVocabulary(): VocabularyEntry[] {
  const rows = rawVocab2000 as RawVocab2000Row[];
  return rows.map((row) => {
    const cefrLevel = row.cefr_level;
    const categorySlug = row.category.toLowerCase().replace(/\s+/g, '-');
    return {
      id: String(row.id),
      englishWord: row.word,
      persianMeaning: row.persian_meaning,
      alternativePersianMeanings: row.additional_persian_meanings ?? [],
      englishDefinition: '',
      ipaPronunciation: row.ipa_us,
      partOfSpeech: row.part_of_speech,
      cefrLevel,
      difficulty: cefrToDifficulty(cefrLevel),
      examples: row.example_en
        ? [{ en: row.example_en, fa: row.example_fa }]
        : [],
      synonyms: row.synonyms ?? [],
      antonyms: row.antonyms ?? [],
      collocations: [],
      phrasalExpressions: [],
      wordFamily: row.word_family ?? [],
      commonMistakes: '',
      usageNotes: '',
      tags: [categorySlug, 'american-english', 'offline'],
      topic: row.category,
      collectionIds: ['all'],
      frequencyLevel:
        cefrLevel === 'A1' || cefrLevel === 'A2'
          ? 'high'
          : cefrLevel === 'B1' || cefrLevel === 'B2'
          ? 'medium'
          : 'academic',
      frequencyRank: row.frequency_rank,
      frequencyCount: row.frequency_count_in_reference,
      cefrHint: row.cefr_hint,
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
    };
  });
}
