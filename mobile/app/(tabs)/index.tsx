import React, { useEffect } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { BookOpen, Flame, History, Library, Search, Sparkles } from 'lucide-react-native';
import { t } from '../../src/core/i18n';
import { useMobileApp } from '../../src/state/AppContext';

export default function HomeScreen() {
  const { ready, profile, settings, stats, words, palette } = useMobileApp();
  const lang = settings.interfaceLanguage;

  useEffect(() => {
    if (ready && !profile.onboardingCompleted) {
      router.replace('/onboarding');
    }
  }, [ready, profile.onboardingCompleted]);

  const dailyGoal = Math.max(1, settings.dailyNewWordGoal);
  const doneToday = Math.min(dailyGoal, stats.todayLearnedOrReviewed);
  const pct = Math.min(100, Math.round((doneToday / dailyGoal) * 100));
  const learnedTotal = words.filter((w) => w.learningStatus !== 'NEW').length;
  const newCount = words.filter((w) => w.learningStatus === 'NEW').length;
  const learningCount = words.filter((w) => w.learningStatus === 'LEARNING').length;
  const reviewCount = words.filter((w) => w.learningStatus === 'REVIEW').length;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.bgCanvas }}
      contentContainerStyle={styles.container}
    >
      <View style={styles.header}>
        <View>
          <Text style={{ color: palette.textMuted, fontSize: 12 }}>{t(lang, 'goodMorning')}</Text>
          <Text style={{ color: palette.textPrimary, fontSize: 20, fontWeight: '800' }}>{profile.name}!</Text>
        </View>
        <View style={styles.headerBadges}>
          <View style={[styles.chip, { backgroundColor: 'rgba(245,158,11,0.14)' }]}>
            <Flame size={14} color={palette.accentAmber} />
            <Text style={{ color: palette.accentAmber, fontSize: 12, fontWeight: '700' }}>
              {stats.currentStreakDays} {t(lang, 'days')}
            </Text>
          </View>
          <View style={[styles.chip, { backgroundColor: 'rgba(90,106,248,0.16)' }]}>
            <Sparkles size={14} color={palette.accentCyan} />
            <Text style={{ color: palette.textPrimary, fontSize: 12, fontWeight: '700' }}>
              {profile.xp} {t(lang, 'xp')}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => router.push('/search')}
            style={[styles.searchBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}
          >
            <Search size={18} color={palette.textPrimary} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={[styles.heroCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.heroTitle, { color: palette.textPrimary }]}>
          {t(lang, 'dailyGoalTitle')}: {dailyGoal} {t(lang, 'wordsUnit')}
        </Text>
        <Text style={[styles.heroCount, { color: palette.textPrimary }]}>
          {doneToday} / {dailyGoal} ({pct}%)
        </Text>
        <View style={styles.metricsRow}>
          <View style={styles.metricCol}>
            <Text style={{ color: palette.textMuted, fontSize: 11 }}>{t(lang, 'wordsLearnedLabel')}</Text>
            <Text style={{ color: palette.textPrimary, fontSize: 18, fontWeight: '700' }}>{learnedTotal}</Text>
          </View>
          <View style={styles.metricCol}>
            <Text style={{ color: palette.textMuted, fontSize: 11 }}>{t(lang, 'masteredWordsLabel')}</Text>
            <Text style={{ color: palette.textPrimary, fontSize: 18, fontWeight: '700' }}>{stats.masteredWords}</Text>
          </View>
          <View style={styles.metricCol}>
            <Text style={{ color: palette.textMuted, fontSize: 11 }}>
              {lang === 'fa' ? 'کل گنجینه' : 'Total Bank'}
            </Text>
            <Text style={{ color: palette.accentCyan, fontSize: 18, fontWeight: '700' }}>
              {words.length.toLocaleString()}
            </Text>
          </View>
        </View>
      </View>

      <TouchableOpacity onPress={() => router.push('/(tabs)/learn')} activeOpacity={0.9}>
        <LinearGradient colors={['#5A6AF8', '#805AF9']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.cta}>
          <BookOpen size={20} color="#fff" />
          <Text style={styles.ctaText}>
            {t(lang, 'startLearning')} · {dailyGoal} {t(lang, 'wordsToday')}
          </Text>
        </LinearGradient>
      </TouchableOpacity>

      <View style={[styles.lexiconCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <View style={styles.sectionHeader}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Library size={18} color={palette.accentCyan} />
            <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>{t(lang, 'learningDecks')}</Text>
          </View>
          <TouchableOpacity onPress={() => router.push('/search')}>
            <Text style={{ color: palette.accentCyan, fontWeight: '600', fontSize: 13 }}>{t(lang, 'seeAll')}</Text>
          </TouchableOpacity>
        </View>
        <Text style={{ color: palette.textSecondary, fontSize: 12 }}>
          {lang === 'fa'
            ? `${words.length.toLocaleString()} لغت انگلیسی آمریکایی کاملاً آفلاین بدون دسته‌بندی`
            : `${words.length.toLocaleString()} American English words · 100% Offline`}
        </Text>
        <View style={styles.breakdownGrid}>
          <View style={[styles.statTile, { borderColor: palette.border }]}>
            <Text style={{ color: palette.textMuted, fontSize: 11 }}>{lang === 'fa' ? 'جدید' : 'New'}</Text>
            <Text style={{ color: palette.textPrimary, fontSize: 16, fontWeight: '700' }}>
              {newCount.toLocaleString()}
            </Text>
          </View>
          <View style={[styles.statTile, { borderColor: palette.border }]}>
            <Text style={{ color: palette.textMuted, fontSize: 11 }}>{lang === 'fa' ? 'در یادگیری' : 'Learning'}</Text>
            <Text style={{ color: palette.accentAmber, fontSize: 16, fontWeight: '700' }}>
              {learningCount.toLocaleString()}
            </Text>
          </View>
          <View style={[styles.statTile, { borderColor: palette.border }]}>
            <Text style={{ color: palette.textMuted, fontSize: 11 }}>{lang === 'fa' ? 'مرور' : 'Review'}</Text>
            <Text style={{ color: palette.accentCyan, fontSize: 16, fontWeight: '700' }}>
              {reviewCount.toLocaleString()}
            </Text>
          </View>
          <View style={[styles.statTile, { borderColor: palette.border }]}>
            <Text style={{ color: palette.textMuted, fontSize: 11 }}>{lang === 'fa' ? 'تثبیت' : 'Mastered'}</Text>
            <Text style={{ color: palette.accentEmerald, fontSize: 16, fontWeight: '700' }}>
              {stats.masteredWords.toLocaleString()}
            </Text>
          </View>
        </View>
      </View>

      <TouchableOpacity
        onPress={() => router.push('/(tabs)/review')}
        style={[styles.reviewBanner, { backgroundColor: palette.surface, borderColor: palette.border }]}
      >
        <View>
          <Text style={{ color: palette.textPrimary, fontWeight: '700', fontSize: 15 }}>{t(lang, 'todaysReview')}</Text>
          <Text style={{ color: palette.textMuted, fontSize: 12, marginTop: 2 }}>
            {stats.dueTodayCount} {t(lang, 'readyForReview')}
          </Text>
        </View>
        <View style={[styles.reviewPill, { borderColor: palette.border }]}>
          <History size={16} color={palette.accentCyan} />
          <Text style={{ color: palette.textPrimary, fontWeight: '600', fontSize: 12 }}>{t(lang, 'reviewNow')}</Text>
        </View>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 18, paddingTop: 52, gap: 16, paddingBottom: 32 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  headerBadges: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  searchBtn: { width: 38, height: 38, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  heroCard: { borderRadius: 24, borderWidth: 1, padding: 20, gap: 10 },
  heroTitle: { fontSize: 17, fontWeight: '700' },
  heroCount: { fontSize: 28, fontWeight: '800' },
  metricsRow: { flexDirection: 'row', gap: 20, marginTop: 8 },
  metricCol: { gap: 2 },
  cta: { borderRadius: 18, paddingVertical: 16, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10 },
  ctaText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  lexiconCard: { borderRadius: 20, borderWidth: 1, padding: 16, gap: 10 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  breakdownGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  statTile: { width: '48%', borderRadius: 14, borderWidth: 1, padding: 12, gap: 2 },
  reviewBanner: { borderRadius: 18, borderWidth: 1, padding: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  reviewPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, borderWidth: 1 },
});
