import React, { useState } from 'react';
import {
  Alert,
  I18nManager,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { t } from '../../src/core/i18n';
import { configureDailyStudyReminder, speakMobileWord } from '../../src/services/mobileServices';
import { useMobileApp } from '../../src/state/AppContext';

export default function SettingsScreen() {
  const { profile, settings, palette, updateProfile, updateSettings, resetProgress } = useMobileApp();
  const lang = settings.interfaceLanguage;
  const [nameInput, setNameInput] = useState(profile.name);

  const toggleLanguage = async () => {
    const nextLang = lang === 'fa' ? 'en' : 'fa';
    await updateSettings({ ...settings, interfaceLanguage: nextLang });
    const shouldRtl = nextLang === 'fa';
    I18nManager.allowRTL(shouldRtl);
    I18nManager.forceRTL(shouldRtl);
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: palette.bgCanvas }} contentContainerStyle={styles.container}>
      <Text style={[styles.title, { color: palette.textPrimary }]}>{t(lang, 'settingsProfile')}</Text>

      {/* Profile Banner */}
      <View style={[styles.profileCard, { backgroundColor: palette.surfaceElevated, borderColor: palette.border }]}>
        <View style={{ flex: 1, gap: 6 }}>
          <TextInput
            value={nameInput}
            onChangeText={setNameInput}
            onEndEditing={() => updateProfile({ ...profile, name: nameInput.trim() || 'Amir Hosseini' })}
            style={[styles.nameInput, { color: palette.textPrimary, borderColor: palette.border }]}
          />
          <Text style={{ color: palette.textSecondary, fontSize: 13 }}>
            {lang === 'fa' ? `سطح ${profile.level} · ${profile.xp} امتیاز` : `Level ${profile.level} · ${profile.xp} XP`}
          </Text>
        </View>
      </View>

      {/* App Preferences */}
      <View style={[styles.sectionCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.sectionTitle, { color: palette.accentCyan }]}>{t(lang, 'appPreferences')}</Text>

        <TouchableOpacity onPress={toggleLanguage} style={styles.rowBetween}>
          <Text style={{ color: palette.textPrimary }}>{t(lang, 'interfaceLanguage')}</Text>
          <Text style={{ color: palette.accentCyan, fontWeight: '700' }}>
            {lang === 'fa' ? 'فارسی (RTL)' : 'English (LTR)'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() =>
            updateSettings({
              ...settings,
              learningDirection: settings.learningDirection === 'en_to_fa' ? 'fa_to_en' : 'en_to_fa',
            })
          }
          style={styles.rowBetween}
        >
          <Text style={{ color: palette.textPrimary }}>{t(lang, 'learningDirection')}</Text>
          <Text style={{ color: palette.textSecondary }}>
            {settings.learningDirection === 'en_to_fa' ? t(lang, 'enToFa') : t(lang, 'faToEn')}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Learning Goals */}
      <View style={[styles.sectionCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.sectionTitle, { color: palette.accentCyan }]}>{t(lang, 'learningGoals')}</Text>

        <View style={styles.rowBetween}>
          <Text style={{ color: palette.textPrimary }}>{t(lang, 'dailyWordGoal')}</Text>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <TouchableOpacity
              onPress={() =>
                updateSettings({
                  ...settings,
                  dailyNewWordGoal: Math.max(5, settings.dailyNewWordGoal - 5),
                })
              }
              style={[styles.stepBtn, { borderColor: palette.border }]}
            >
              <Text style={{ color: palette.textPrimary }}>-</Text>
            </TouchableOpacity>
            <Text style={{ color: palette.textPrimary, fontWeight: '700' }}>{settings.dailyNewWordGoal}</Text>
            <TouchableOpacity
              onPress={() =>
                updateSettings({
                  ...settings,
                  dailyNewWordGoal: Math.min(60, settings.dailyNewWordGoal + 5),
                })
              }
              style={[styles.stepBtn, { borderColor: palette.border }]}
            >
              <Text style={{ color: palette.textPrimary }}>+</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.rowBetween}>
          <Text style={{ color: palette.textPrimary }}>{t(lang, 'studyReminders')}</Text>
          <Switch
            value={settings.notificationsEnabled}
            onValueChange={async (val) => {
              await configureDailyStudyReminder(val, settings.reminderTime, lang);
              await updateSettings({ ...settings, notificationsEnabled: val });
            }}
          />
        </View>
      </View>

      {/* Appearance & Experience */}
      <View style={[styles.sectionCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <Text style={[styles.sectionTitle, { color: palette.accentCyan }]}>
          {t(lang, 'appearanceExperience')}
        </Text>

        <TouchableOpacity
          onPress={() =>
            updateSettings({ ...settings, theme: settings.theme === 'dark' ? 'light' : 'dark' })
          }
          style={styles.rowBetween}
        >
          <Text style={{ color: palette.textPrimary }}>{t(lang, 'themeMode')}</Text>
          <Text style={{ color: palette.textSecondary }}>
            {settings.theme === 'dark' ? t(lang, 'darkMidnight') : t(lang, 'lightMode')}
          </Text>
        </TouchableOpacity>

        <View style={styles.rowBetween}>
          <View>
            <Text style={{ color: palette.textPrimary }}>{t(lang, 'pronunciationAudio')}</Text>
            <Text style={{ color: palette.textMuted, fontSize: 11 }}>
              {lang === 'fa' ? '🇺🇸 انگلیسی آمریکایی (آفلاین)' : '🇺🇸 American English (Offline)'}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => speakMobileWord('Serendipity', 'us', settings.speechRate)}
            style={[styles.stepBtn, { width: 'auto', paddingHorizontal: 12, borderColor: palette.accentCyan }]}
          >
            <Text style={{ color: palette.accentCyan, fontSize: 12, fontWeight: '700' }}>
              {lang === 'fa' ? 'تست صدا' : 'Test Audio'}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.rowBetween}>
          <Text style={{ color: palette.textPrimary }}>{t(lang, 'flashcard3d')}</Text>
          <Switch
            value={settings.flashcard3DEnabled}
            onValueChange={(v) => updateSettings({ ...settings, flashcard3DEnabled: v })}
          />
        </View>

        <View style={styles.rowBetween}>
          <Text style={{ color: palette.textPrimary }}>{t(lang, 'gamification')}</Text>
          <Switch
            value={settings.gamificationEnabled}
            onValueChange={(v) => updateSettings({ ...settings, gamificationEnabled: v })}
          />
        </View>
      </View>

      {/* Actions */}
      <View style={[styles.sectionCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <TouchableOpacity onPress={() => router.push('/search')} style={styles.rowBetween}>
          <Text style={{ color: palette.textPrimary }}>{t(lang, 'learningDecks')} & Search</Text>
          <Text style={{ color: palette.accentCyan }}>Open</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() =>
            Alert.alert(
              t(lang, 'resetProgress'),
              lang === 'fa'
                ? 'آیا مطمئن هستید؟ تمامی تاریخچه مرورها پاک می‌شود.'
                : 'Reset all spaced repetition history?',
              [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Reset', style: 'destructive', onPress: () => resetProgress() },
              ]
            )
          }
          style={styles.rowBetween}
        >
          <Text style={{ color: palette.accentRose, fontWeight: '700' }}>{t(lang, 'resetProgress')}</Text>
          <Text style={{ color: palette.textMuted }}>v1.0.0</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 18, paddingTop: 52, gap: 14, paddingBottom: 40 },
  title: { fontSize: 22, fontWeight: '800' },
  profileCard: { borderRadius: 20, borderWidth: 1, padding: 16 },
  nameInput: { borderBottomWidth: 1, fontSize: 18, fontWeight: '700', paddingVertical: 4 },
  sectionCard: { borderRadius: 20, borderWidth: 1, padding: 16, gap: 14 },
  sectionTitle: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  stepBtn: { width: 30, height: 30, borderRadius: 8, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
