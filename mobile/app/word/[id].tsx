import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { formatPos, formatStatus, t } from '../../src/core/i18n';
import { askMobileAiAssistant, speakMobileWord } from '../../src/services/mobileServices';
import { useMobileApp } from '../../src/state/AppContext';

export default function WordDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { words, settings, palette, toggleFavorite, addOrUpdateWord } = useMobileApp();
  const lang = settings.interfaceLanguage;
  const word = words.find((w) => w.id === id);

  const [note, setNote] = useState(word?.personalNotes ?? '');
  const [aiReply, setAiReply] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  if (!word) {
    return (
      <View style={[styles.center, { backgroundColor: palette.bgCanvas }]}>
        <Text style={{ color: palette.textPrimary }}>Word not found</Text>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={{ color: palette.accentCyan, marginTop: 12 }}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const handleSaveNote = async () => {
    await addOrUpdateWord({
      ...word,
      personalNotes: note,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleAskAi = async () => {
    setAiLoading(true);
    try {
      const answer = await askMobileAiAssistant({
        word: word.englishWord,
        persianMeaning: word.persianMeaning,
        cefrLevel: word.cefrLevel,
        task: 'explain_nuance',
        interfaceLanguage: lang,
      });
      setAiReply(answer);
    } catch (err) {
      setAiReply(err instanceof Error ? err.message : 'Unable to reach AI service');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: palette.bgCanvas }} contentContainerStyle={styles.container}>
      <View style={styles.topRow}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={{ color: palette.accentCyan, fontWeight: '700' }}>
            {lang === 'fa' ? 'بازگشت' : 'Back'}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => toggleFavorite(word.id)}>
          <Text style={{ color: word.isFavorite ? palette.accentAmber : palette.textMuted, fontWeight: '700' }}>
            {word.isFavorite ? '★ Favorite' : '☆ Favorite'}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.wordTitle, { color: palette.textPrimary }]}>{word.englishWord}</Text>
        <Text style={{ color: palette.textSecondary }}>{word.ipaPronunciation}</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <TouchableOpacity
            onPress={() => speakMobileWord(word.englishWord, 'us', settings.speechRate)}
            style={[styles.audioBtn, { borderColor: palette.border }]}
          >
            <Text style={{ color: palette.textPrimary }}>
              {lang === 'fa' ? '🇺🇸 تلفظ آمریکایی' : '🇺🇸 American Audio'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => speakMobileWord(word.englishWord, 'us', Math.max(0.65, settings.speechRate * 0.75))}
            style={[styles.audioBtn, { borderColor: palette.border }]}
          >
            <Text style={{ color: palette.textSecondary }}>0.75x</Text>
          </TouchableOpacity>
        </View>
        <Text style={[styles.persianTitle, { color: palette.textPrimary }]}>{word.persianMeaning}</Text>
        <Text style={{ color: palette.textMuted, fontSize: 12 }}>
          {formatPos(word.partOfSpeech, lang)} · {formatStatus(word.learningStatus, lang)}
        </Text>
        <Text style={{ color: palette.textSecondary, fontSize: 14, marginTop: 6 }}>{word.englishDefinition}</Text>
      </View>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.sectionTitle, { color: palette.accentCyan }]}>{t(lang, 'exampleSentence')}</Text>
        {word.examples.map((ex, i) => (
          <View key={i} style={{ gap: 4 }}>
            <Text style={{ color: palette.textPrimary }}>{ex.en}</Text>
            <Text style={{ color: palette.textSecondary }}>{ex.fa}</Text>
          </View>
        ))}
        {word.synonyms.length > 0 && (
          <Text style={{ color: palette.textMuted, fontSize: 13 }}>
            {t(lang, 'synonyms')}: {word.synonyms.join(', ')}
          </Text>
        )}
        {word.collocations.length > 0 && (
          <Text style={{ color: palette.textMuted, fontSize: 13 }}>
            {t(lang, 'collocations')}: {word.collocations.join(' · ')}
          </Text>
        )}
      </View>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.sectionTitle, { color: palette.accentCyan }]}>{t(lang, 'personalNotes')}</Text>
        <TextInput
          value={note}
          onChangeText={setNote}
          multiline
          placeholder={lang === 'fa' ? 'یادداشت شخصی بنویسید...' : 'Write a personal note...'}
          placeholderTextColor={palette.textMuted}
          style={[styles.noteInput, { color: palette.textPrimary, borderColor: palette.border }]}
        />
        <TouchableOpacity
          onPress={handleSaveNote}
          style={[styles.primaryBtn, { backgroundColor: palette.accentIndigo }]}
        >
          <Text style={{ color: '#fff', fontWeight: '700' }}>{t(lang, 'saveNote')}</Text>
        </TouchableOpacity>
      </View>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <TouchableOpacity
          onPress={handleAskAi}
          disabled={aiLoading}
          style={[styles.primaryBtn, { backgroundColor: palette.accentCyan }]}
        >
          <Text style={{ color: '#0F172A', fontWeight: '700' }}>
            {aiLoading ? '...' : t(lang, 'askAi')}
          </Text>
        </TouchableOpacity>
        {aiReply && <Text style={{ color: palette.textSecondary, fontSize: 13, lineHeight: 20 }}>{aiReply}</Text>}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  container: { padding: 18, paddingTop: 52, gap: 14, paddingBottom: 40 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  card: { borderRadius: 20, borderWidth: 1, padding: 16, gap: 10 },
  wordTitle: { fontSize: 28, fontWeight: '800' },
  persianTitle: { fontSize: 22, fontWeight: '800', marginTop: 4 },
  audioBtn: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 8 },
  sectionTitle: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  noteInput: { borderRadius: 12, borderWidth: 1, padding: 12, minHeight: 80, textAlignVertical: 'top' },
  primaryBtn: { borderRadius: 12, padding: 12, alignItems: 'center' },
});
