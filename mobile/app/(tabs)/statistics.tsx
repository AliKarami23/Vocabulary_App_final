import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { computeStatistics } from '../../src/core/statsEngine';
import { t } from '../../src/core/i18n';
import { useMobileApp } from '../../src/state/AppContext';

export default function StatisticsScreen() {
  const { words, collections, reviewLogs, profile, settings, palette } = useMobileApp();
  const lang = settings.interfaceLanguage;
  const [rangeDays, setRangeDays] = useState<7 | 30 | 90>(7);

  const rangeStats = useMemo(
    () => computeStatistics(words, collections, reviewLogs, [], rangeDays),
    [words, collections, reviewLogs, rangeDays]
  );

  return (
    <ScrollView style={{ flex: 1, backgroundColor: palette.bgCanvas }} contentContainerStyle={styles.container}>
      <Text style={[styles.title, { color: palette.textPrimary }]}>{t(lang, 'navStats')}</Text>

      <View style={styles.rangeRow}>
        {([7, 30, 90] as const).map((days) => (
          <TouchableOpacity
            key={days}
            onPress={() => setRangeDays(days)}
            style={[
              styles.rangeBtn,
              {
                backgroundColor: rangeDays === days ? palette.accentIndigo : palette.surface,
                borderColor: palette.border,
              },
            ]}
          >
            <Text style={{ color: rangeDays === days ? '#fff' : palette.textSecondary, fontWeight: '700' }}>
              {days} {t(lang, 'days')}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.metricsGrid}>
        <View style={[styles.metricBox, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.metricVal, { color: palette.accentEmerald }]}>
            {rangeStats.masteredWords}
          </Text>
          <Text style={[styles.metricLbl, { color: palette.textMuted }]}>{t(lang, 'masteredWordsLabel')}</Text>
        </View>
        <View style={[styles.metricBox, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.metricVal, { color: palette.accentCyan }]}>
            {rangeStats.averageAccuracyPercent}%
          </Text>
          <Text style={[styles.metricLbl, { color: palette.textMuted }]}>{t(lang, 'accuracy')}</Text>
        </View>
        <View style={[styles.metricBox, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.metricVal, { color: palette.accentAmber }]}>
            {rangeStats.currentStreakDays}
          </Text>
          <Text style={[styles.metricLbl, { color: palette.textMuted }]}>
            {lang === 'fa' ? 'زنجیره روزانه' : 'Streak'}
          </Text>
        </View>
        <View style={[styles.metricBox, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Text style={[styles.metricVal, { color: palette.accentViolet }]}>{profile.xp}</Text>
          <Text style={[styles.metricLbl, { color: palette.textMuted }]}>{t(lang, 'xp')}</Text>
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>
          {lang === 'fa' ? 'تسلط بر اساس سطح CEFR' : 'CEFR Level Breakdown'}
        </Text>
        {rangeStats.cefrProgress.map((item) => {
          const pct = item.total > 0 ? Math.round((item.learned / item.total) * 100) : 0;
          return (
            <View key={item.level} style={{ gap: 4 }}>
              <View style={styles.rowBetween}>
                <Text style={{ color: palette.textPrimary, fontWeight: '700' }}>{item.level}</Text>
                <Text style={{ color: palette.textMuted, fontSize: 12 }}>
                  {item.learned}/{item.total} ({pct}%)
                </Text>
              </View>
              <View style={[styles.barTrack, { backgroundColor: palette.border }]}>
                <View
                  style={[styles.barFill, { width: `${pct}%`, backgroundColor: palette.accentCyan }]}
                />
              </View>
            </View>
          );
        })}
      </View>

      <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.cardTitle, { color: palette.textPrimary }]}>
          {lang === 'fa' ? 'نشان‌های دستاورد' : 'Achievements'}
        </Text>
        {rangeStats.achievements.map((badge) => (
          <View key={badge.id} style={[styles.rowBetween, { paddingVertical: 4 }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: palette.textPrimary, fontWeight: '700' }}>
                {lang === 'fa' ? badge.titleFa : badge.titleEn}
              </Text>
              <Text style={{ color: palette.textMuted, fontSize: 12 }}>
                {lang === 'fa' ? badge.descriptionFa : badge.descriptionEn}
              </Text>
            </View>
            <Text
              style={{
                color: badge.unlocked ? palette.accentEmerald : palette.textMuted,
                fontWeight: '700',
              }}
            >
              {badge.progress}/{badge.target}
            </Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 18, paddingTop: 52, gap: 14, paddingBottom: 40 },
  title: { fontSize: 22, fontWeight: '800' },
  rangeRow: { flexDirection: 'row', gap: 8 },
  rangeBtn: { flex: 1, borderRadius: 12, borderWidth: 1, paddingVertical: 10, alignItems: 'center' },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metricBox: { width: '48%', borderRadius: 18, borderWidth: 1, padding: 14, gap: 4 },
  metricVal: { fontSize: 24, fontWeight: '800' },
  metricLbl: { fontSize: 12 },
  card: { borderRadius: 20, borderWidth: 1, padding: 16, gap: 10 },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  barTrack: { height: 7, borderRadius: 99, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 99 },
});
