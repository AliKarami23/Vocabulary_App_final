import type { LearningModeId, VocabularyEntry } from './types';

export interface QuizQuestion {
  id: string;
  word: VocabularyEntry;
  mode: Exclude<LearningModeId, 'classic_flashcard' | 'reverse_flashcard' | 'matching_game' | 'mixed_review'>;
  prompt: string;
  subPrompt?: string;
  options?: string[];
  correctAnswer: string;
  hint?: string;
}

export interface MatchingPair {
  wordId: string;
  englishWord: string;
  persianMeaning: string;
}

export function normalizeAnswer(input: string): string {
  return input.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function checkTextAnswer(userInput: string, expected: string): boolean {
  return normalizeAnswer(userInput) === normalizeAnswer(expected);
}

export function maskWordInSentence(sentence: string, word: string): string {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`\\b${escaped}\\w*\\b`, 'i');
  if (regex.test(sentence)) {
    return sentence.replace(regex, '________');
  }
  return `${sentence} (________)`;
}

function pickDistractors(
  target: VocabularyEntry,
  pool: VocabularyEntry[],
  count: number,
  selector: (w: VocabularyEntry) => string
): string[] {
  const targetVal = selector(target);
  const candidates = pool
    .filter((w) => w.id !== target.id && selector(w) !== targetVal)
    .map(selector);

  const unique = Array.from(new Set(candidates));
  // Deterministic-friendly shuffle using simple rotation + sort salt
  const shuffled = [...unique].sort((a, b) => a.localeCompare(b));
  const picked: string[] = [];
  for (let i = 0; i < shuffled.length && picked.length < count; i += 1) {
    picked.push(shuffled[(i * 7 + target.englishWord.length) % shuffled.length]);
  }
  return Array.from(new Set(picked)).slice(0, count);
}

function deterministicMix<T>(items: T[], seedStr: string): T[] {
  let hash = 0;
  for (let i = 0; i < seedStr.length; i += 1) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  return [...items].sort((a, b) => {
    const sa = JSON.stringify(a);
    const sb = JSON.stringify(b);
    const ha = (hash ^ sa.length * 17) % 97;
    const hb = (hash ^ sb.length * 17) % 97;
    return ha - hb;
  });
}

export function buildQuizQuestions(
  targets: VocabularyEntry[],
  fullPool: VocabularyEntry[],
  mode: LearningModeId
): QuizQuestion[] {
  const effectivePool = fullPool.length >= 4 ? fullPool : targets;
  const subModes: Array<QuizQuestion['mode']> = [
    'multiple_choice',
    'definition_quiz',
    'fill_blank',
    'listening_quiz',
    'spelling_practice',
  ];

  return targets.map((word, idx) => {
    const resolvedMode: QuizQuestion['mode'] =
      mode === 'mixed_review'
        ? subModes[idx % subModes.length]
        : mode === 'classic_flashcard' ||
          mode === 'reverse_flashcard' ||
          mode === 'matching_game'
        ? 'multiple_choice'
        : mode;

    if (resolvedMode === 'multiple_choice') {
      const distractors = pickDistractors(word, effectivePool, 3, (w) => w.persianMeaning);
      const options = deterministicMix([word.persianMeaning, ...distractors], word.id);
      return {
        id: `q_${word.id}_${idx}`,
        word,
        mode: resolvedMode,
        prompt: word.englishWord,
        subPrompt: word.ipaPronunciation,
        options,
        correctAnswer: word.persianMeaning,
      };
    }

    if (resolvedMode === 'definition_quiz') {
      const distractors = pickDistractors(word, effectivePool, 3, (w) => w.englishWord);
      const options = deterministicMix([word.englishWord, ...distractors], word.id + '_def');
      return {
        id: `q_${word.id}_${idx}`,
        word,
        mode: resolvedMode,
        prompt: word.englishDefinition,
        subPrompt: word.persianMeaning,
        options,
        correctAnswer: word.englishWord,
      };
    }

    if (resolvedMode === 'fill_blank') {
      const ex = word.examples[0]?.en ?? `We use ${word.englishWord} in context.`;
      const masked = maskWordInSentence(ex, word.englishWord);
      const distractors = pickDistractors(word, effectivePool, 3, (w) => w.englishWord);
      const options = deterministicMix([word.englishWord, ...distractors], word.id + '_fill');
      return {
        id: `q_${word.id}_${idx}`,
        word,
        mode: resolvedMode,
        prompt: masked,
        subPrompt: word.examples[0]?.fa ?? word.persianMeaning,
        options,
        correctAnswer: word.englishWord,
      };
    }

    if (resolvedMode === 'listening_quiz') {
      const distractors = pickDistractors(word, effectivePool, 3, (w) => w.persianMeaning);
      const options = deterministicMix([word.persianMeaning, ...distractors], word.id + '_listen');
      return {
        id: `q_${word.id}_${idx}`,
        word,
        mode: resolvedMode,
        prompt: word.englishWord,
        subPrompt: word.ipaPronunciation,
        options,
        correctAnswer: word.persianMeaning,
      };
    }

    // spelling_practice or pronunciation_practice
    return {
      id: `q_${word.id}_${idx}`,
      word,
      mode: resolvedMode,
      prompt: word.persianMeaning,
      subPrompt: word.englishDefinition,
      correctAnswer: word.englishWord,
      hint: `${word.englishWord[0]}••• (${word.englishWord.length} letters)`,
    };
  });
}

export function buildMatchingPairs(words: VocabularyEntry[], limit = 5): MatchingPair[] {
  return words.slice(0, limit).map((w) => ({
    wordId: w.id,
    englishWord: w.englishWord,
    persianMeaning: w.persianMeaning,
  }));
}

export function calculateSessionXP(correctCount: number, totalCount: number, mode: LearningModeId): number {
  const base = correctCount * 12 + totalCount * 3;
  const bonus = totalCount > 0 && correctCount === totalCount ? 25 : 0;
  const modeBonus = mode === 'mixed_review' || mode === 'spelling_practice' ? 10 : 0;
  return base + bonus + modeBonus;
}
