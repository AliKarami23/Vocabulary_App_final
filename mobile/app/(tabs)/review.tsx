import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { buildStudyQueue } from '../../src/core/fsrs';
import { formatStatus, t } from '../../src/core/i18n';
import { Flashcard3D } from '../../src/components/Flashcard3D';
import { useMobileApp } from '../../src/state/AppContext';

export default function ReviewScreen() {
  const { words, settings, palette, gradeWord, toggleFavorite } = useMobileApp();
  const lang = settings.interfaceLanguage;
  const [sessionActive, setSessionActive] = useState(false);

  const dueWords = useMemo(
    () => buildStudyQueue(words, 0, settings.dailyReviewGoal, 0, 0).dueWords,
    [words, settings.dailyReviewGoal]
  );

  const weakWords = useMemo(
    () => words.filter((w) => w.lapses > 0 || w.learningStatus === 'LEARNING').slice(0, 12),
    [words]
  );

  if (sessionActive && dueWords.length > 0) {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: palette.bgCanvas }} contentContainerStyle={styles.container}>
        <Flashcard3D
          words={dueWords}
          settings={settings}
          palette={palette}
          onGrade={(w, g, ms) => gradeWord(w, g, ms, 'classic_flashcard')}
          onToggleFavorite={toggleFavorite}
          onOpenDetail={(id) => router.push(`/word/${id}`)}
          onFinish={() => setSessionActive(false)}
        />
      </ScrollView>
    );
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: palette.bgCanvas }} contentContainerStyle={styles.container}>
      <Text style={[styles.title, { color: palette.textPrimary }]}>{t(lang, 'todaysReview')}</Text>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={{ color: palette.accentCyan, fontSize: 32, fontWeight: '800' }}>{dueWords.length}</Text>
        <Text style={{ color: palette.textSecondary, fontSize: 14 }}>{t(lang, 'readyForReview')}</Text>
        {dueWords.length > 0 ? (
          <TouchableOpacity
            onPress={() => setSessionActive(true)}
            style={[styles.primaryBtn, { backgroundColor: palette.accentIndigo }]}
          >
            <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>{t(lang, 'reviewNow')}</Text>
          </TouchableOpacity>
        ) : (
          <Text style={{ color: palette.textMuted, fontSize: 13 }}>{t(lang, 'noDueDesc')}</Text>
        )}
      </View>

      <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
        {lang === 'fa' ? 'لغات نیازمند تمرکز بیشتر' : 'Words Needing Extra Focus'}
      </Text>

      {weakWords.length === 0 ? (
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={{ color: palette.textMuted, fontSize: 13 }}>
            {lang === 'fa'
              ? 'هنوز لغتی با خطا یا وضعیت در حال یادگیری ثبت نشده است.'
              : 'No weak or lapsed words yet. Keep learning!'}
          </Text>
        </View>
      ) : (
        weakWords.map((word) => (
          <TouchableOpacity
            key={word.id}
            onPress={() => router.push(`/word/${word.id}`)}
            style={[styles.rowCard, { backgroundColor: palette.surface, borderColor: palette.border }]}
          >
            <View>
              <Text style={{ color: palette.textPrimary, fontWeight: '700', fontSize: 16 }}>
                {word.englishWord}
              </Text>
              <Text style={{ color: palette.textSecondary, fontSize: 13 }}>{word.persianMeaning}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ color: palette.accentAmber, fontSize: 12, fontWeight: '600' }}>
                {formatStatus(word.learningStatus, lang)}
              </Text>
              <Text style={{ color: palette.textMuted, fontSize: 11 }}>{word.cefrLevel}</Text>
            </View>
          </TouchableOpacity>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 18, paddingTop: 52, gap: 14, paddingBottom: 40 },
  title: { fontSize: 22, fontWeight: '800' },
  sectionTitle: { fontSize: 16, fontWeight: '700', marginTop: 8 },
  card: { borderRadius: 20, borderWidth: 1, padding: 18, gap: 10 },
  primaryBtn: { borderRadius: 14, padding: 14, alignItems: 'center', marginTop: 6 },
  rowCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});
