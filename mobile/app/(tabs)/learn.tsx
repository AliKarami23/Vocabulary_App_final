import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { t } from '../../src/core/i18n';
import { buildQuizQuestions, checkTextAnswer } from '../../src/core/quizEngine';
import type { LearningModeId } from '../../src/core/types';
import { Flashcard3D } from '../../src/components/Flashcard3D';
import { speakMobileWord } from '../../src/services/mobileServices';
import { useMobileApp } from '../../src/state/AppContext';

const MODES: Array<{ id: LearningModeId; en: string; fa: string }> = [
  { id: 'classic_flashcard', en: 'Classic Flashcards', fa: 'فلش‌کارت کلاسیک' },
  { id: 'reverse_flashcard', en: 'Reverse Flashcards', fa: 'فلش‌کارت معکوس' },
  { id: 'multiple_choice', en: 'Multiple Choice', fa: 'چهارگزینه‌ای' },
  { id: 'definition_quiz', en: 'English Definition Quiz', fa: 'حدس از تعریف انگلیسی' },
  { id: 'fill_blank', en: 'Fill in the Blank', fa: 'تکمیل جمله' },
  { id: 'listening_quiz', en: 'Listening Quiz', fa: 'آزمون شنیداری' },
  { id: 'pronunciation_practice', en: 'Pronunciation Practice', fa: 'تمرین تلفظ' },
  { id: 'spelling_practice', en: 'Spelling Practice', fa: 'تمرین املا' },
  { id: 'matching_game', en: 'Matching Game', fa: 'بازی تطبیق' },
  { id: 'mixed_review', en: 'Mixed Review', fa: 'مرور ترکیبی' },
];

export default function LearnScreen() {
  const { words, settings, palette, gradeWord, toggleFavorite } = useMobileApp();
  const lang = settings.interfaceLanguage;
  const [activeMode, setActiveMode] = useState<LearningModeId | null>(null);
  const [qIdx, setQIdx] = useState(0);
  const [typed, setTyped] = useState('');
  const [answered, setAnswered] = useState<string | null>(null);

  const deckWords = useMemo(() => {
    return words.slice(0, settings.dailyNewWordGoal);
  }, [words, settings.dailyNewWordGoal]);

  const quizItems = useMemo(() => {
    if (!activeMode || activeMode === 'classic_flashcard' || activeMode === 'reverse_flashcard') return [];
    return buildQuizQuestions(deckWords.slice(0, 8), words, activeMode);
  }, [activeMode, deckWords, words]);

  if (activeMode === 'classic_flashcard' || activeMode === 'reverse_flashcard') {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: palette.bgCanvas }} contentContainerStyle={styles.container}>
        <Flashcard3D
          words={deckWords}
          settings={settings}
          palette={palette}
          onGrade={(w, g, ms) => gradeWord(w, g, ms, activeMode)}
          onToggleFavorite={toggleFavorite}
          onOpenDetail={(id) => router.push(`/word/${id}`)}
          onFinish={() => setActiveMode(null)}
        />
      </ScrollView>
    );
  }

  if (activeMode && quizItems[qIdx]) {
    const q = quizItems[qIdx];
    return (
      <ScrollView style={{ flex: 1, backgroundColor: palette.bgCanvas }} contentContainerStyle={styles.container}>
        <View style={styles.topBar}>
          <Text style={{ color: palette.textSecondary, fontWeight: '700' }}>
            {qIdx + 1} / {quizItems.length}
          </Text>
          <TouchableOpacity onPress={() => setActiveMode(null)}>
            <Text style={{ color: palette.accentCyan, fontWeight: '600' }}>{lang === 'fa' ? 'خروج' : 'Exit'}</Text>
          </TouchableOpacity>
        </View>

        <View style={[styles.quizCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          {q.mode === 'listening_quiz' ? (
            <TouchableOpacity
              onPress={() => speakMobileWord(q.word.englishWord, 'us', settings.speechRate)}
              style={[styles.playBtn, { backgroundColor: palette.accentIndigo }]}
            >
              <Text style={{ color: '#fff', fontWeight: '700' }}>
                {lang === 'fa' ? '🇺🇸 پخش تلفظ آمریکایی' : '🇺🇸 Play American Pronunciation'}
              </Text>
            </TouchableOpacity>
          ) : (
            <Text style={[styles.prompt, { color: palette.textPrimary }]}>{q.prompt}</Text>
          )}

          {q.options ? (
            q.options.map((opt) => (
              <TouchableOpacity
                key={opt}
                onPress={() => {
                  if (answered) return;
                  setAnswered(opt);
                  gradeWord(q.word, opt === q.correctAnswer ? 'good' : 'again', 2200, activeMode);
                }}
                style={[
                  styles.optionBtn,
                  {
                    borderColor:
                      answered === opt
                        ? opt === q.correctAnswer
                          ? palette.accentEmerald
                          : palette.accentRose
                        : palette.border,
                  },
                ]}
              >
                <Text style={{ color: palette.textPrimary }}>{opt}</Text>
              </TouchableOpacity>
            ))
          ) : (
            <View style={{ gap: 10 }}>
              <TextInput
                value={typed}
                onChangeText={setTyped}
                placeholder="Type English word..."
                placeholderTextColor={palette.textMuted}
                style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]}
              />
              <TouchableOpacity
                onPress={() => {
                  const ok = checkTextAnswer(typed, q.correctAnswer);
                  setAnswered(ok ? q.correctAnswer : 'wrong');
                  gradeWord(q.word, ok ? 'easy' : 'again', 3000, activeMode);
                }}
                style={[styles.playBtn, { backgroundColor: palette.accentCyan }]}
              >
                <Text style={{ color: '#0F172A', fontWeight: '700' }}>
                  {lang === 'fa' ? 'بررسی پاسخ' : 'Check Answer'}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {answered && (
            <TouchableOpacity
              onPress={() => {
                setAnswered(null);
                setTyped('');
                if (qIdx + 1 >= quizItems.length) {
                  setActiveMode(null);
                  setQIdx(0);
                } else {
                  setQIdx(qIdx + 1);
                }
              }}
              style={[styles.playBtn, { backgroundColor: palette.accentIndigo }]}
            >
              <Text style={{ color: '#fff', fontWeight: '700' }}>
                {qIdx + 1 >= quizItems.length ? t(lang, 'sessionComplete') : lang === 'fa' ? 'بعدی' : 'Next'}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: palette.bgCanvas }} contentContainerStyle={styles.container}>
      <Text style={[styles.pageTitle, { color: palette.textPrimary }]}>{t(lang, 'navLearn')}</Text>
      {MODES.map((m) => (
        <TouchableOpacity
          key={m.id}
          onPress={() => {
            setQIdx(0);
            setAnswered(null);
            setActiveMode(m.id);
          }}
          style={[styles.modeCard, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <Text style={{ color: palette.textPrimary, fontWeight: '700', fontSize: 15 }}>
            {lang === 'fa' ? m.fa : m.en}
          </Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 18, paddingTop: 52, gap: 12 },
  pageTitle: { fontSize: 22, fontWeight: '800', marginBottom: 6 },
  modeCard: { borderRadius: 16, borderWidth: 1, padding: 16 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  quizCard: { borderRadius: 22, borderWidth: 1, padding: 20, gap: 12 },
  prompt: { fontSize: 20, fontWeight: '700', textAlign: 'center' },
  optionBtn: { borderRadius: 14, borderWidth: 1, padding: 14 },
  playBtn: { borderRadius: 14, padding: 14, alignItems: 'center' },
  input: { borderRadius: 14, borderWidth: 1, padding: 12, textAlign: 'center', fontSize: 16 },
});
