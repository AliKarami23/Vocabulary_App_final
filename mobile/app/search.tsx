import React, { useMemo, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { formatStatus, t } from '../src/core/i18n';
import { searchVocabulary } from '../src/core/searchEngine';
import type { LearningStatus, VocabularyEntry } from '../src/core/types';
import { useMobileApp } from '../src/state/AppContext';

const PAGE_SIZE = 50;

export default function SearchScreen() {
  const { words, settings, palette, addOrUpdateWord } = useMobileApp();
  const lang = settings.interfaceLanguage;
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<LearningStatus | 'ALL'>('ALL');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [showAdd, setShowAdd] = useState(false);
  const [newEn, setNewEn] = useState('');
  const [newFa, setNewFa] = useState('');
  const [newDef, setNewDef] = useState('');

  const results = useMemo(
    () =>
      searchVocabulary(words, {
        query,
        cefrLevel: 'ALL',
        partOfSpeech: 'ALL',
        collectionId: 'ALL',
        learningStatus: statusFilter,
        favoritesOnly: false,
        difficulty: 'ALL',
      }),
    [words, query, statusFilter]
  );

  const visibleResults = useMemo(() => results.slice(0, limit), [results, limit]);

  const handleSaveWord = async () => {
    const cleanEn = newEn.trim();
    const cleanFa = newFa.trim();
    if (!cleanEn || !cleanFa) {
      Alert.alert('Validation', lang === 'fa' ? 'لغت و معنی فارسی الزامی است.' : 'Word and Persian meaning are required.');
      return;
    }
    const duplicate = words.some((w) => w.englishWord.toLowerCase() === cleanEn.toLowerCase());
    if (duplicate) {
      Alert.alert('Duplicate', lang === 'fa' ? 'این لغت قبلا اضافه شده است.' : 'This word already exists.');
      return;
    }
    const nowIso = new Date().toISOString();
    const entry: VocabularyEntry = {
      id: `word_${Date.now()}`,
      englishWord: cleanEn,
      persianMeaning: cleanFa,
      alternativePersianMeanings: [],
      englishDefinition: newDef.trim(),
      ipaPronunciation: '',
      partOfSpeech: 'noun',
      cefrLevel: 'B1',
      difficulty: 3,
      examples: [],
      synonyms: [],
      antonyms: [],
      collocations: [],
      phrasalExpressions: [],
      wordFamily: [],
      commonMistakes: '',
      usageNotes: '',
      tags: ['custom'],
      topic: 'american_english',
      collectionIds: ['all'],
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
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    await addOrUpdateWord(entry);
    setNewEn('');
    setNewFa('');
    setNewDef('');
    setShowAdd(false);
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: palette.bgCanvas }} contentContainerStyle={styles.container}>
      <View style={styles.topRow}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={{ color: palette.accentCyan, fontWeight: '700' }}>
            {lang === 'fa' ? 'بازگشت' : 'Back'}
          </Text>
        </TouchableOpacity>
        <Text style={[styles.title, { color: palette.textPrimary }]}>{t(lang, 'learningDecks')}</Text>
        <TouchableOpacity onPress={() => setShowAdd(!showAdd)}>
          <Text style={{ color: palette.accentEmerald, fontWeight: '700' }}>+ {t(lang, 'addWord')}</Text>
        </TouchableOpacity>
      </View>

      {showAdd && (
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <TextInput
            value={newEn}
            onChangeText={setNewEn}
            placeholder="English Word (US)"
            placeholderTextColor={palette.textMuted}
            style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]}
          />
          <TextInput
            value={newFa}
            onChangeText={setNewFa}
            placeholder="معنی فارسی"
            placeholderTextColor={palette.textMuted}
            style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]}
          />
          <TextInput
            value={newDef}
            onChangeText={setNewDef}
            placeholder="English Definition (optional)"
            placeholderTextColor={palette.textMuted}
            style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]}
          />
          <TouchableOpacity
            onPress={handleSaveWord}
            style={[styles.saveBtn, { backgroundColor: palette.accentIndigo }]}
          >
            <Text style={{ color: '#fff', fontWeight: '700' }}>{t(lang, 'addWord')}</Text>
          </TouchableOpacity>
        </View>
      )}

      <TextInput
        value={query}
        onChangeText={(txt) => {
          setQuery(txt);
          setLimit(PAGE_SIZE);
        }}
        placeholder={t(lang, 'searchPlaceholder')}
        placeholderTextColor={palette.textMuted}
        style={[styles.input, { backgroundColor: palette.surface, color: palette.textPrimary, borderColor: palette.border }]}
      />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {(['ALL', 'NEW', 'LEARNING', 'REVIEW', 'MASTERED'] as const).map((st) => (
          <TouchableOpacity
            key={st}
            onPress={() => {
              setStatusFilter(st);
              setLimit(PAGE_SIZE);
            }}
            style={[
              styles.chip,
              {
                backgroundColor: statusFilter === st ? palette.accentIndigo : palette.surface,
                borderColor: palette.border,
              },
            ]}
          >
            <Text style={{ color: statusFilter === st ? '#fff' : palette.textSecondary, fontSize: 12 }}>
              {st === 'ALL' ? (lang === 'fa' ? 'همه وضعیت‌ها' : 'All Statuses') : formatStatus(st, lang)}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <Text style={{ color: palette.textMuted, fontSize: 12 }}>
        {lang === 'fa'
          ? `نمایش ${visibleResults.length.toLocaleString()} از ${results.length.toLocaleString()} لغت`
          : `Showing ${visibleResults.length.toLocaleString()} of ${results.length.toLocaleString()} words`}
      </Text>

      {visibleResults.map((w) => (
        <TouchableOpacity
          key={w.id}
          onPress={() => router.push(`/word/${w.id}`)}
          style={[styles.rowCard, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <View style={{ flex: 1, paddingEnd: 8 }}>
            <Text style={{ color: palette.textPrimary, fontWeight: '700', fontSize: 16 }}>{w.englishWord}</Text>
            <Text style={{ color: palette.textSecondary, fontSize: 13 }}>{w.persianMeaning}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ color: palette.accentCyan, fontSize: 12 }}>{w.ipaPronunciation}</Text>
            <Text style={{ color: palette.textMuted, fontSize: 11 }}>{formatStatus(w.learningStatus, lang)}</Text>
          </View>
        </TouchableOpacity>
      ))}

      {results.length > visibleResults.length && (
        <TouchableOpacity
          onPress={() => setLimit((prev) => prev + PAGE_SIZE)}
          style={[styles.moreBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <Text style={{ color: palette.accentCyan, fontWeight: '700', fontSize: 13 }}>
            {lang === 'fa'
              ? `نمایش ${Math.min(PAGE_SIZE, results.length - visibleResults.length)} لغت بیشتر`
              : `Load ${Math.min(PAGE_SIZE, results.length - visibleResults.length)} more`}
          </Text>
        </TouchableOpacity>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 18, paddingTop: 52, gap: 12, paddingBottom: 40 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 18, fontWeight: '800' },
  card: { borderRadius: 18, borderWidth: 1, padding: 14, gap: 10 },
  input: { borderRadius: 14, borderWidth: 1, padding: 12, fontSize: 14 },
  saveBtn: { borderRadius: 12, padding: 12, alignItems: 'center' },
  chip: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 7 },
  rowCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  moreBtn: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    alignItems: 'center',
  },
});
