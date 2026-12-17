import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { speakMobileWord } from '../src/services/mobileServices';
import { useMobileApp } from '../src/state/AppContext';

export default function OnboardingScreen() {
  const { profile, settings, words, palette, updateProfile, updateSettings } = useMobileApp();
  const [lang, setLang] = useState(settings.interfaceLanguage);
  const [name, setName] = useState(profile.name === 'Amir Hosseini' ? '' : profile.name);
  const [dailyGoal, setDailyGoal] = useState(settings.dailyNewWordGoal);
  const [direction, setDirection] = useState(settings.learningDirection);

  const finishOnboarding = async () => {
    await updateSettings({
      ...settings,
      interfaceLanguage: lang,
      dailyNewWordGoal: dailyGoal,
      learningDirection: direction,
      preferredAccent: 'us',
    });
    await updateProfile({
      ...profile,
      name: name.trim() || 'زبان‌آموز',
      onboardingCompleted: true,
    });
    router.replace('/(tabs)');
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: palette.bgCanvas }} contentContainerStyle={styles.container}>
      <Text style={[styles.title, { color: palette.textPrimary }]}>
        {lang === 'fa' ? 'به لومینالکس خوش آمدید' : 'Welcome to LuminaLex'}
      </Text>
      <Text style={{ color: palette.textSecondary, fontSize: 14, lineHeight: 22 }}>
        {lang === 'fa'
          ? `یادگیری کامل انگلیسی آمریکایی با بیش از ${words.length.toLocaleString('fa-IR')} لغت کاملاً آفلاین، فلش‌کارت سه‌بعدی و تلفظ آمریکایی`
          : `Master ${words.length.toLocaleString()} American English words completely offline with 3D flashcards and FSRS spaced repetition.`}
      </Text>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={{ color: palette.accentCyan, fontWeight: '700' }}>
          {lang === 'fa' ? 'نام شما' : 'Your Name'}
        </Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder={lang === 'fa' ? 'مثلاً امیر حسینی' : 'e.g. Amir Hosseini'}
          placeholderTextColor={palette.textMuted}
          style={[styles.input, { color: palette.textPrimary, borderColor: palette.border }]}
        />
      </View>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={{ color: palette.accentCyan, fontWeight: '700' }}>
          {lang === 'fa' ? 'زبان رابط کاربری' : 'Interface Language'}
        </Text>
        <View style={styles.row}>
          {(['fa', 'en'] as const).map((item) => (
            <TouchableOpacity
              key={item}
              onPress={() => setLang(item)}
              style={[
                styles.chip,
                {
                  backgroundColor: lang === item ? palette.accentIndigo : 'transparent',
                  borderColor: palette.border,
                },
              ]}
            >
              <Text style={{ color: lang === item ? '#fff' : palette.textPrimary }}>
                {item === 'fa' ? 'فارسی (RTL)' : 'English (LTR)'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={{ color: palette.accentCyan, fontWeight: '700' }}>
          {lang === 'fa' ? 'هدف روزانه لغات' : 'Daily Word Goal'}
        </Text>
        <View style={styles.row}>
          {[10, 20, 30, 50].map((num) => (
            <TouchableOpacity
              key={num}
              onPress={() => setDailyGoal(num)}
              style={[
                styles.chip,
                {
                  backgroundColor: dailyGoal === num ? palette.accentIndigo : 'transparent',
                  borderColor: palette.border,
                },
              ]}
            >
              <Text style={{ color: dailyGoal === num ? '#fff' : palette.textPrimary, fontWeight: '700' }}>
                {num}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={{ color: palette.accentCyan, fontWeight: '700' }}>
          {lang === 'fa' ? 'جهت کارت و تلفظ' : 'Card Direction & Accent'}
        </Text>
        <View style={styles.row}>
          {(['en_to_fa', 'fa_to_en'] as const).map((dir) => (
            <TouchableOpacity
              key={dir}
              onPress={() => setDirection(dir)}
              style={[
                styles.chip,
                {
                  backgroundColor: direction === dir ? palette.accentIndigo : 'transparent',
                  borderColor: palette.border,
                },
              ]}
            >
              <Text style={{ color: direction === dir ? '#fff' : palette.textPrimary }}>
                {dir === 'en_to_fa' ? 'EN → فارسی' : 'فارسی → EN'}
              </Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity
            onPress={() => speakMobileWord('Serendipity', 'us', 1.0)}
            style={[styles.chip, { borderColor: palette.accentCyan }]}
          >
            <Text style={{ color: palette.accentCyan, fontWeight: '700' }}>
              🇺🇸 {lang === 'fa' ? 'آمریکایی (تست صدا)' : 'American English (Test)'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <TouchableOpacity
        onPress={finishOnboarding}
        style={[styles.primaryBtn, { backgroundColor: palette.accentIndigo }]}
      >
        <Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>
          {lang === 'fa' ? 'شروع یادگیری (آفلاین)' : 'Start Learning (Offline)'}
        </Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, paddingTop: 64, gap: 16, paddingBottom: 40 },
  title: { fontSize: 26, fontWeight: '800' },
  card: { borderRadius: 20, borderWidth: 1, padding: 16, gap: 12 },
  input: { borderRadius: 12, borderWidth: 1, padding: 12, fontSize: 15 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 9 },
  primaryBtn: { borderRadius: 16, padding: 16, alignItems: 'center', marginTop: 8 },
});
