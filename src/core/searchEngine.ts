import type { SearchFilters, VocabularyEntry } from './types';

export function normalizeText(text: string): string {
  return text
    .trim()
    .toLowerCase()
    // Normalize Arabic/Persian Kaf and Yeh variants for reliable Persian search
    .replace(/ي/g, 'ی')
    .replace(/ى/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[\u200c\u064b-\u065f]/g, '');
}

export function searchVocabulary(
  words: VocabularyEntry[],
  filters: SearchFilters
): VocabularyEntry[] {
  const q = normalizeText(filters.query);

  const filtered = words.filter((w) => {
    if (filters.cefrLevel !== 'ALL' && w.cefrLevel !== filters.cefrLevel) {
      return false;
    }
    if (filters.partOfSpeech !== 'ALL' && w.partOfSpeech !== filters.partOfSpeech) {
      return false;
    }
    if (filters.collectionId !== 'ALL' && !w.collectionIds.includes(filters.collectionId)) {
      return false;
    }
    if (filters.learningStatus !== 'ALL' && w.learningStatus !== filters.learningStatus) {
      return false;
    }
    if (filters.favoritesOnly && !w.isFavorite) {
      return false;
    }
    if (filters.difficulty !== 'ALL' && w.difficulty !== filters.difficulty) {
      return false;
    }

    if (!q) return true;

    const haystacks = [
      w.englishWord,
      w.persianMeaning,
      ...w.alternativePersianMeanings,
      w.englishDefinition,
      ...w.synonyms,
      ...w.antonyms,
      ...w.wordFamily,
      w.topic,
      ...w.tags,
      ...w.collocations,
      ...w.examples.flatMap((ex) => [ex.en, ex.fa]),
      ...w.collectionIds,
    ];

    return haystacks.some((item) => normalizeText(item).includes(q));
  });

  if (!q) return filtered;

  return filtered.sort((a, b) => {
    const score = (w: VocabularyEntry): number => {
      const en = normalizeText(w.englishWord);
      if (en === q) return 0;
      if (en.startsWith(q)) return 1;
      if (en.includes(q)) return 2;
      if (normalizeText(w.persianMeaning).includes(q)) return 3;
      return 4;
    };
    return score(a) - score(b);
  });
}
