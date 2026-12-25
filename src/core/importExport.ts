import type { CEFRLevel, PartOfSpeech, VocabularyEntry } from './types';

export interface ImportResult {
  added: VocabularyEntry[];
  duplicatesSkipped: string[];
  errors: string[];
}

function makeId(prefix = 'custom'): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function isDuplicateEnglishWord(
  candidate: string,
  existing: VocabularyEntry[],
  excludeId?: string
): VocabularyEntry | undefined {
  const target = candidate.trim().toLowerCase();
  return existing.find(
    (w) => w.id !== excludeId && w.englishWord.trim().toLowerCase() === target
  );
}

export function exportVocabularyToJSON(words: VocabularyEntry[]): string {
  return JSON.stringify(
    {
      format: 'luminalex-v1',
      exportedAt: new Date().toISOString(),
      count: words.length,
      words,
    },
    null,
    2
  );
}

function escapeCsvCell(val: string): string {
  const cleaned = val.replace(/\r?\n/g, ' ');
  if (cleaned.includes(',') || cleaned.includes('"')) {
    return `"${cleaned.replace(/"/g, '""')}"`;
  }
  return cleaned;
}

export function exportVocabularyToCSV(words: VocabularyEntry[]): string {
  const header = [
    'englishWord',
    'persianMeaning',
    'ipaPronunciation',
    'partOfSpeech',
    'cefrLevel',
    'exampleEn',
    'exampleFa',
    'synonyms',
    'collections',
  ].join(',');

  const rows = words.map((w) =>
    [
      escapeCsvCell(w.englishWord),
      escapeCsvCell(w.persianMeaning),
      escapeCsvCell(w.ipaPronunciation),
      escapeCsvCell(w.partOfSpeech),
      escapeCsvCell(w.cefrLevel),
      escapeCsvCell(w.examples[0]?.en ?? ''),
      escapeCsvCell(w.examples[0]?.fa ?? ''),
      escapeCsvCell(w.synonyms.join('; ')),
      escapeCsvCell(w.collectionIds.join('; ')),
    ].join(',')
  );

  return [header, ...rows].join('\n');
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function normalizeCefr(val: unknown): CEFRLevel {
  const s = String(val ?? 'B1').toUpperCase();
  return (['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].includes(s) ? s : 'B1') as CEFRLevel;
}

function normalizePos(val: unknown): PartOfSpeech {
  const s = String(val ?? 'noun').toLowerCase();
  const allowed: PartOfSpeech[] = [
    'noun',
    'verb',
    'adjective',
    'adverb',
    'phrasal_verb',
    'idiom',
    'preposition',
    'conjunction',
    'pronoun',
    'determiner',
    'modal_verb',
    'interjection',
    'phrase',
    'expression',
  ];
  return (allowed.includes(s as PartOfSpeech) ? s : 'noun') as PartOfSpeech;
}

export function importVocabularyFromText(
  rawText: string,
  existingWords: VocabularyEntry[],
  defaultCollectionId = 'essential_english'
): ImportResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { added: [], duplicatesSkipped: [], errors: ['Imported content is empty.'] };
  }

  const now = new Date().toISOString();
  const added: VocabularyEntry[] = [];
  const duplicatesSkipped: string[] = [];
  const errors: string[] = [];

  const knownSet = new Set(existingWords.map((w) => w.englishWord.trim().toLowerCase()));

  // Try JSON first if starts with { or [
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      const list: unknown[] = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.words)
        ? parsed.words
        : [];
      if (list.length === 0) {
        return { added: [], duplicatesSkipped: [], errors: ['JSON must contain an array of words or { words: [...] }.'] };
      }

      list.forEach((raw, idx) => {
        if (!raw || typeof raw !== 'object') {
          errors.push(`Row ${idx + 1}: Invalid object.`);
          return;
        }
        const obj = raw as Record<string, unknown>;
        const en = String(obj.englishWord ?? obj.word ?? '').trim();
        const fa = String(obj.persianMeaning ?? obj.meaning ?? '').trim();
        if (!en || !fa) {
          errors.push(`Row ${idx + 1}: Both englishWord and persianMeaning are required.`);
          return;
        }
        if (knownSet.has(en.toLowerCase())) {
          duplicatesSkipped.push(en);
          return;
        }
        knownSet.add(en.toLowerCase());

        const examples = Array.isArray(obj.examples)
          ? (obj.examples as Array<{ en: string; fa: string }>)
          : obj.exampleEn
          ? [{ en: String(obj.exampleEn), fa: String(obj.exampleFa ?? '') }]
          : [];

        added.push({
          id: makeId('imp'),
          englishWord: en,
          persianMeaning: fa,
          alternativePersianMeanings: Array.isArray(obj.alternativePersianMeanings)
            ? obj.alternativePersianMeanings.map(String)
            : [],
          englishDefinition: String(obj.englishDefinition ?? ''),
          ipaPronunciation: String(obj.ipaPronunciation ?? ''),
          partOfSpeech: normalizePos(obj.partOfSpeech),
          cefrLevel: normalizeCefr(obj.cefrLevel),
          difficulty: 2,
          examples,
          synonyms: Array.isArray(obj.synonyms) ? obj.synonyms.map(String) : [],
          antonyms: Array.isArray(obj.antonyms) ? obj.antonyms.map(String) : [],
          collocations: Array.isArray(obj.collocations) ? obj.collocations.map(String) : [],
          phrasalExpressions: [],
          wordFamily: [],
          commonMistakes: String(obj.commonMistakes ?? ''),
          usageNotes: String(obj.usageNotes ?? ''),
          tags: Array.isArray(obj.tags) ? obj.tags.map(String) : ['imported'],
          topic: defaultCollectionId,
          collectionIds: Array.isArray(obj.collectionIds) && obj.collectionIds.length > 0
            ? obj.collectionIds.map(String)
            : [defaultCollectionId],
          frequencyLevel: 'medium',
          isFavorite: Boolean(obj.isFavorite),
          personalNotes: String(obj.personalNotes ?? ''),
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
        });
      });
      return { added, duplicatesSkipped, errors };
    } catch {
      return { added: [], duplicatesSkipped: [], errors: ['Invalid JSON syntax. Please check formatting.'] };
    }
  }

  // CSV parsing
  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) {
    return { added: [], duplicatesSkipped: [], errors: ['CSV file has no lines.'] };
  }

  const firstCells = parseCsvLine(lines[0]).map((c) => c.toLowerCase());
  const hasHeader = firstCells[0] === 'englishword' || firstCells[0] === 'word' || firstCells[0] === 'english';
  const startIndex = hasHeader ? 1 : 0;

  if (hasHeader && lines.length === 1) {
    return { added: [], duplicatesSkipped: [], errors: ['CSV contains only a header row and no vocabulary entries.'] };
  }

  for (let i = startIndex; i < lines.length; i += 1) {
    const cells = parseCsvLine(lines[i]);
    const en = (cells[0] ?? '').trim();
    const fa = (cells[1] ?? '').trim();
    if (!en || !fa) {
      errors.push(`Line ${i + 1}: Expected at least English word and Persian meaning.`);
      continue;
    }
    if (knownSet.has(en.toLowerCase())) {
      duplicatesSkipped.push(en);
      continue;
    }
    knownSet.add(en.toLowerCase());

    const ipa = cells[2] ?? '';
    const pos = normalizePos(cells[3]);
    const cefr = normalizeCefr(cells[4]);
    const exEn = cells[5] ?? '';
    const exFa = cells[6] ?? '';
    const syn = cells[7] ? cells[7].split(';').map((s) => s.trim()).filter(Boolean) : [];
    const cols = cells[8] ? cells[8].split(';').map((s) => s.trim()).filter(Boolean) : [defaultCollectionId];

    added.push({
      id: makeId('csv'),
      englishWord: en,
      persianMeaning: fa,
      alternativePersianMeanings: [],
      englishDefinition: '',
      ipaPronunciation: ipa,
      partOfSpeech: pos,
      cefrLevel: cefr,
      difficulty: 2,
      examples: exEn ? [{ en: exEn, fa: exFa }] : [],
      synonyms: syn,
      antonyms: [],
      collocations: [],
      phrasalExpressions: [],
      wordFamily: [],
      commonMistakes: '',
      usageNotes: '',
      tags: ['imported'],
      topic: cols[0] ?? defaultCollectionId,
      collectionIds: cols.length > 0 ? cols : [defaultCollectionId],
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
    });
  }

  return { added, duplicatesSkipped, errors };
}
