import { useState } from 'react';
import {
  Award,
  Bell,
  Cloud,
  Database,
  Download,
  Edit3,
  Globe,
  Moon,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Target,
  Volume2,
} from 'lucide-react';
import { t } from '../core/i18n';
import { exportVocabularyToCSV, exportVocabularyToJSON } from '../core/importExport';
import type { AppSettings, UserProfile, VocabularyEntry } from '../core/types';
import {
  getSpeechEnginePreference,
  setSpeechEnginePreference,
  speakEnglishWord,
  type SpeechEnginePreference,
} from '../services/audioService';
import { calculateLevelFromXP } from '../services/storage';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsScreenProps {
  profile: UserProfile;
  settings: AppSettings;
  words: VocabularyEntry[];
  onUpdateProfile: (next: UserProfile) => void;
  onUpdateSettings: (next: AppSettings) => void;
  onRestoreSample: () => void;
  onResetProgress: () => void;
  onStartCleanDatabase: () => void;
}

export function SettingsScreen({
  profile,
  settings,
  words,
  onUpdateProfile,
  onUpdateSettings,
  onRestoreSample,
  onResetProgress,
  onStartCleanDatabase,
}: SettingsScreenProps) {
  const lang = settings.interfaceLanguage;
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(profile.name);
  const [confirmAction, setConfirmAction] = useState<'reset' | 'clean' | null>(null);
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);
  const [audioTested, setAudioTested] = useState(false);
  const [audioEngine, setAudioEngine] = useState<SpeechEnginePreference>(() =>
    getSpeechEnginePreference()
  );
  const [audioStatusNote, setAudioStatusNote] = useState<string | null>(null);

  const lvlInfo = calculateLevelFromXP(profile.xp);

  const handleToggleNotifications = async () => {
    const nextEnabled = !settings.notificationsEnabled;
    if (nextEnabled && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      try {
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') {
          setNotifFeedback(
            lang === 'fa'
              ? 'دسترسی اعلان مرورگر رد شد؛ تنظیم در حالت محلی ذخیره شد.'
              : 'Browser notification permission denied; local preference saved.'
          );
          return;
        }
      } catch {
        // Ignore if unsupported
      }
    }
    setNotifFeedback(null);
    onUpdateSettings({ ...settings, notificationsEnabled: nextEnabled });
  };

  const downloadFile = (content: string, name: string, type: string) => {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {/* Header matching Reference Image 1 */}
      <div className="flex items-center justify-between">
        <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
          {t(lang, 'settingsProfile')}
        </h1>
        <div className="flex items-center gap-2">
          <PWAInstallButton lang={lang} variant="compact" />
          <button
            type="button"
            onClick={() => setEditingName((v) => !v)}
            aria-label="Edit profile"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-slate-200/70 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200"
          >
            <Edit3 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Profile Hero Card (matches Reference Image 1 top banner) */}
      <section className="glass-surface rounded-3xl p-5 flex items-center justify-between gap-4 relative overflow-hidden">
        <div className="flex items-center gap-4 min-w-0 flex-1">
          <div className="w-14 h-14 rounded-full bg-gradient-to-br from-sky-400/30 to-indigo-500/35 border border-sky-400/40 flex items-center justify-center font-display font-bold text-lg text-sky-600 dark:text-sky-200 shrink-0">
            {profile.name.trim().slice(0, 2).toUpperCase() || 'AH'}
          </div>
          <div className="min-w-0 flex-1 space-y-1.5">
            {editingName ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="px-3 py-1.5 rounded-xl bg-white dark:bg-white/10 text-sm w-44"
                />
                <button
                  type="button"
                  onClick={() => {
                    onUpdateProfile({ ...profile, name: nameInput.trim() || 'Amir Hosseini' });
                    setEditingName(false);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-sky-500 text-white text-xs font-semibold"
                >
                  {lang === 'fa' ? 'ذخیره' : 'Save'}
                </button>
              </div>
            ) : (
              <div className="font-display text-lg font-bold text-slate-900 dark:text-white truncate">
                {profile.name}
              </div>
            )}
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {profile.isGuest ? (lang === 'fa' ? 'حالت مهمان محلی' : 'Local Learner') : profile.cloudEmail} ·{' '}
              {lang === 'fa' ? `سطح پیشرفت ${lvlInfo.level}` : `Progress Level ${lvlInfo.level}`}
            </div>
            <div className="w-full max-w-xs h-1.5 rounded-full bg-slate-200 dark:bg-white/[0.08] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-400 to-indigo-400"
                style={{ width: `${Math.max(8, lvlInfo.percent)}%` }}
              />
            </div>
          </div>
        </div>

        <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center shrink-0 shadow-[0_0_24px_rgba(245,158,11,0.2)]">
          <Award className="w-7 h-7 text-amber-400" />
        </div>
      </section>

      {/* Group 1: App Preferences */}
      <section className="glass-surface rounded-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200/70 dark:border-white/[0.06] font-display font-bold text-sm text-slate-900 dark:text-white">
          {t(lang, 'appPreferences')}
        </div>

        <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06] text-sm">
          <div className="px-5 py-3.5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Globe className="w-4 h-4 text-sky-400" />
              <span>{t(lang, 'interfaceLanguage')}</span>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-white/[0.06]">
              <button
                type="button"
                onClick={() => onUpdateSettings({ ...settings, interfaceLanguage: 'fa' })}
                className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                  settings.interfaceLanguage === 'fa' ? 'bg-sky-500 text-white' : 'text-slate-500 dark:text-slate-300'
                }`}
              >
                فارسی (RTL)
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ ...settings, interfaceLanguage: 'en' })}
                className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                  settings.interfaceLanguage === 'en' ? 'bg-sky-500 text-white' : 'text-slate-500 dark:text-slate-300'
                }`}
              >
                English (LTR)
              </button>
            </div>
          </div>

          <div className="px-5 py-3.5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Sparkles className="w-4 h-4 text-indigo-400" />
              <span>{t(lang, 'learningDirection')}</span>
            </div>
            <select
              value={settings.learningDirection}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  learningDirection: e.target.value as AppSettings['learningDirection'],
                })
              }
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#131C35] border border-slate-200 dark:border-white/[0.1] text-xs"
            >
              <option value="en_to_fa">{t(lang, 'enToFa')}</option>
              <option value="fa_to_en">{t(lang, 'faToEn')}</option>
            </select>
          </div>
        </div>
      </section>

      {/* Group 2: Learning Goals */}
      <section className="glass-surface rounded-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200/70 dark:border-white/[0.06] font-display font-bold text-sm text-slate-900 dark:text-white">
          {t(lang, 'learningGoals')}
        </div>

        <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06] text-sm">
          <div className="px-5 py-3.5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Target className="w-4 h-4 text-emerald-400" />
              <span>{t(lang, 'dailyWordGoal')}</span>
            </div>
            <select
              value={settings.dailyNewWordGoal}
              onChange={(e) => onUpdateSettings({ ...settings, dailyNewWordGoal: Number(e.target.value) })}
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#131C35] border border-slate-200 dark:border-white/[0.1] text-xs font-mono-tabular"
            >
              {[10, 15, 20, 30, 50].map((n) => (
                <option key={n} value={n}>{n} {t(lang, 'wordsUnit')}</option>
              ))}
            </select>
          </div>

          <div className="px-5 py-3.5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Target className="w-4 h-4 text-amber-400" />
              <span>{t(lang, 'dailyReviewGoal')}</span>
            </div>
            <select
              value={settings.dailyReviewGoal}
              onChange={(e) => onUpdateSettings({ ...settings, dailyReviewGoal: Number(e.target.value) })}
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#131C35] border border-slate-200 dark:border-white/[0.1] text-xs font-mono-tabular"
            >
              {[20, 40, 60, 100].map((n) => (
                <option key={n} value={n}>{n} {t(lang, 'wordsUnit')}</option>
              ))}
            </select>
          </div>

          <div className="px-5 py-3.5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Bell className="w-4 h-4 text-sky-400" />
              <span>{t(lang, 'studyReminders')}</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="time"
                value={settings.reminderTime}
                onChange={(e) => onUpdateSettings({ ...settings, reminderTime: e.target.value })}
                className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-white/[0.06] text-xs font-mono-tabular"
              />
              <button
                type="button"
                role="switch"
                aria-checked={settings.notificationsEnabled}
                onClick={handleToggleNotifications}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                  settings.notificationsEnabled
                    ? 'bg-sky-500 text-white'
                    : 'bg-slate-200 dark:bg-white/[0.1] text-slate-600 dark:text-slate-300'
                }`}
              >
                {settings.notificationsEnabled ? (lang === 'fa' ? 'فعال' : 'On') : lang === 'fa' ? 'خاموش' : 'Off'}
              </button>
            </div>
          </div>
          {notifFeedback && (
            <div className="px-5 py-2 text-xs text-amber-500">{notifFeedback}</div>
          )}
        </div>
      </section>

      {/* Group 3: Appearance & Experience */}
      <section className="glass-surface rounded-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200/70 dark:border-white/[0.06] font-display font-bold text-sm text-slate-900 dark:text-white">
          {t(lang, 'appearanceExperience')}
        </div>

        <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06] text-sm">
          <div className="px-5 py-3.5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Moon className="w-4 h-4 text-indigo-400" />
              <span>{t(lang, 'themeMode')}</span>
            </div>
            <select
              value={settings.theme}
              onChange={(e) => onUpdateSettings({ ...settings, theme: e.target.value as AppSettings['theme'] })}
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#131C35] border border-slate-200 dark:border-white/[0.1] text-xs"
            >
              <option value="dark">{t(lang, 'darkMidnight')}</option>
              <option value="light">{t(lang, 'lightMode')}</option>
              <option value="system">{lang === 'fa' ? 'هماهنگ با سیستم' : 'System'}</option>
            </select>
          </div>

          <div className="px-5 py-3.5 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Volume2 className="w-4 h-4 text-sky-400 shrink-0" />
                <div>
                  <div>{t(lang, 'pronunciationAudio')}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {lang === 'fa'
                      ? '🇺🇸 انگلیسی آمریکایی (استودیویی طبیعی + آفلاین)'
                      : '🇺🇸 American English (Studio Human + Offline)'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAudioTested(true);
                  setAudioStatusNote(null);
                  const res = speakEnglishWord('opportunity', 'us', settings.speechRate, lang, (ev) => {
                    if (ev.phase === 'loading') {
                      setAudioStatusNote(
                        ev.engine === 'online-mp3'
                          ? lang === 'fa'
                            ? 'در حال پخش صدای استودیویی...'
                            : 'Loading studio pronunciation...'
                          : lang === 'fa'
                          ? 'در حال آماده‌سازی صدای آفلاین...'
                          : 'Preparing offline audio...'
                      );
                    } else if (ev.phase === 'playing') {
                      if (ev.engine === 'online-mp3') {
                        const sourceLabel =
                          ev.sourceHost === 'oxford'
                            ? lang === 'fa'
                              ? 'آکسفورد'
                              : 'Oxford'
                            : ev.sourceHost === 'google'
                            ? lang === 'fa'
                              ? 'گوگل'
                              : 'Google US'
                            : lang === 'fa'
                            ? 'استودیویی'
                            : 'Studio HD';
                        setAudioStatusNote(
                          lang === 'fa'
                            ? `پخش با صدای انسانی طبیعی (${sourceLabel})`
                            : `Playing natural studio voice (${sourceLabel})`
                        );
                      } else if (ev.engine === 'speech-synthesis') {
                        setAudioStatusNote(
                          lang === 'fa'
                            ? 'پخش با صدای سیستم دستگاه'
                            : 'Playing with device voice'
                        );
                      } else {
                        setAudioStatusNote(
                          lang === 'fa'
                            ? 'پخش با موتور آفلاین اضطراری (رباتیک)'
                            : 'Playing with offline fallback engine'
                        );
                      }
                    } else if (ev.phase === 'failed') {
                      setAudioStatusNote(
                        lang === 'fa'
                          ? 'پخش نشد؛ اینترنت را بررسی کنید یا موتور «صدای سیستم دستگاه» را امتحان کنید.'
                          : 'Could not play; check internet or try Device System Voice.'
                      );
                    }
                  });
                  if (res.loading && res.message) {
                    setAudioStatusNote(res.message);
                  }
                  setTimeout(() => setAudioTested(false), 1800);
                }}
                className="touch-manipulation min-h-[36px] px-3.5 py-1.5 rounded-xl bg-sky-500/15 border border-sky-400/35 text-xs font-semibold text-sky-600 dark:text-sky-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Volume2 className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {audioTested
                    ? lang === 'fa'
                      ? 'در حال پخش...'
                      : 'Playing...'
                    : lang === 'fa'
                    ? 'تست صدا'
                    : 'Test Audio'}
                </span>
              </button>
            </div>
            <div className="flex items-center justify-between gap-3 ps-7">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'fa' ? 'موتور تلفظ' : 'Speech engine'}
              </span>
              <select
                aria-label={lang === 'fa' ? 'موتور تلفظ' : 'Speech engine'}
                value={audioEngine}
                onChange={(e) => {
                  const next = e.target.value as SpeechEnginePreference;
                  setAudioEngine(next);
                  setSpeechEnginePreference(next);
                  setAudioStatusNote(null);
                }}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#131C35] border border-slate-200 dark:border-white/[0.1] text-xs"
              >
                <option value="auto">
                  {lang === 'fa' ? 'خودکار (صدای طبیعی استودیویی)' : 'Auto (Studio Human Voice)'}
                </option>
                <option value="studio">
                  {lang === 'fa' ? 'فقط صدای استودیویی آنلاین (واضح)' : 'Studio Online Voice (HD)'}
                </option>
                <option value="device">
                  {lang === 'fa' ? 'صدای سیستم دستگاه (آفلاین)' : 'Device System Voice'}
                </option>
                <option value="offline">
                  {lang === 'fa' ? 'موتور آفلاین اضطراری (رباتیک)' : 'Offline Fallback (Robotic)'}
                </option>
              </select>
            </div>
            {audioStatusNote && (
              <div className="ps-7 text-xs text-sky-600 dark:text-sky-300">
                {audioStatusNote}
              </div>
            )}
          </div>

          <div className="px-5 py-3.5 flex items-center justify-between gap-4">
            <span>{t(lang, 'flashcard3d')}</span>
            <button
              type="button"
              role="switch"
              aria-checked={settings.flashcard3DEnabled}
              onClick={() => onUpdateSettings({ ...settings, flashcard3DEnabled: !settings.flashcard3DEnabled })}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold ${
                settings.flashcard3DEnabled ? 'bg-sky-500 text-white' : 'bg-slate-200 dark:bg-white/[0.1]'
              }`}
            >
              {settings.flashcard3DEnabled ? (lang === 'fa' ? 'سه‌بعدی فعال' : 'Smooth 3D · On') : 'Off'}
            </button>
          </div>

          <div className="px-5 py-3.5 flex items-center justify-between gap-4">
            <span>{t(lang, 'gamification')}</span>
            <button
              type="button"
              role="switch"
              aria-checked={settings.gamificationEnabled}
              onClick={() => onUpdateSettings({ ...settings, gamificationEnabled: !settings.gamificationEnabled })}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold ${
                settings.gamificationEnabled ? 'bg-emerald-500 text-slate-950' : 'bg-slate-200 dark:bg-white/[0.1]'
              }`}
            >
              {settings.gamificationEnabled ? (lang === 'fa' ? 'فعال' : 'Enabled') : lang === 'fa' ? 'خاموش' : 'Disabled'}
            </button>
          </div>

          <div className="px-5 py-3.5 flex items-center justify-between gap-4">
            <span>{lang === 'fa' ? 'اندازه متن' : 'Font Size'}</span>
            <select
              value={settings.fontSizeScale}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  fontSizeScale: e.target.value as AppSettings['fontSizeScale'],
                })
              }
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#131C35] border border-slate-200 dark:border-white/[0.1] text-xs"
            >
              <option value="compact">{lang === 'fa' ? 'فشرده' : 'Compact'}</option>
              <option value="standard">{lang === 'fa' ? 'استاندارد' : 'Standard'}</option>
              <option value="large">{lang === 'fa' ? 'بزرگ' : 'Large'}</option>
            </select>
          </div>
        </div>
      </section>

      {/* Group 4: Account, Data & Mobile Build Info */}
      <section className="glass-surface rounded-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200/70 dark:border-white/[0.06] font-display font-bold text-sm text-slate-900 dark:text-white">
          {t(lang, 'accountData')}
        </div>

        <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06] text-sm">
          <div className="px-5 py-3.5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Cloud className="w-4 h-4 text-sky-400" />
              <div>
                <div>{t(lang, 'cloudSync')}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'fa'
                    ? 'حالت محلی آفلاین فعال است (بدون نیاز به ورود)'
                    : 'Local offline-first storage active (guest mode)'}
                </div>
              </div>
            </div>
            <span className="text-xs font-mono-tabular text-emerald-500 whitespace-nowrap shrink-0">
              {words.length.toLocaleString()} {t(lang, 'wordsUnit')}
            </span>
          </div>

          <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Download className="w-4 h-4 text-indigo-400" />
              <span>{t(lang, 'exportData')}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => downloadFile(exportVocabularyToJSON(words), 'luminalex-backup.json', 'application/json')}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-white/[0.07] text-xs font-semibold"
              >
                JSON
              </button>
              <button
                type="button"
                onClick={() => downloadFile(exportVocabularyToCSV(words), 'luminalex-backup.csv', 'text/csv')}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-white/[0.07] text-xs font-semibold"
              >
                CSV
              </button>
            </div>
          </div>

          <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Database className="w-4 h-4 text-amber-400" />
              <span>{t(lang, 'restoreSample')}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onRestoreSample}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-white/[0.07] text-xs font-semibold"
              >
                {lang === 'fa' ? 'بازیابی گنجینه کامل (۲٬۰۰۰ لغت)' : 'Restore Full 2,000 Bank'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmAction('clean')}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-white/[0.07] text-xs font-semibold text-amber-500"
              >
                {lang === 'fa' ? 'دیتابیس خالی' : 'Start Clean'}
              </button>
            </div>
          </div>

          <div className="px-5 py-3.5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <div>
                <div>{lang === 'fa' ? 'حریم خصوصی و امنیت' : 'Privacy & Local Security'}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'fa'
                    ? 'کلیدهای API هرگز در کد کلاینت ذخیره نمی‌شوند؛ تمام داده‌های شما به‌صورت محلی نگهداری می‌شوند.'
                    : 'No API keys stored client-side; study records stay locally on your device.'}
                </div>
              </div>
            </div>
          </div>

          <div className="px-5 py-3.5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Smartphone className="w-4 h-4 text-sky-400" />
              <div>
                <div>{lang === 'fa' ? 'پروژه موبایل React Native / Expo' : 'React Native / Expo Mobile Build'}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'fa'
                    ? 'پیکربندی کامل Android APK و iOS در پوشه mobile/ و eas.json آماده است.'
                    : 'Complete Android APK & iOS EAS configuration included in /mobile/.'}
                </div>
              </div>
            </div>
            <span className="text-xs font-mono-tabular text-slate-400">v1.0.0</span>
          </div>

          <div className="px-5 py-3.5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 text-rose-500">
              <RotateCcw className="w-4 h-4" />
              <span>{t(lang, 'resetProgress')}</span>
            </div>
            <button
              type="button"
              onClick={() => setConfirmAction('reset')}
              className="px-3 py-1.5 rounded-xl bg-rose-500/15 text-rose-500 text-xs font-semibold"
            >
              {lang === 'fa' ? 'بازنشانی' : 'Reset'}
            </button>
          </div>
        </div>
      </section>

      {/* Confirmation Dialog for Destructive Actions */}
      {confirmAction && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-start justify-center overflow-y-auto app-safe-modal-pad"
        >
          <div className="glass-card-elevated rounded-3xl p-6 max-w-sm w-full my-auto app-safe-modal-max-h space-y-4">
            <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
              {confirmAction === 'reset'
                ? lang === 'fa'
                  ? 'بازنشانی کامل پیشرفت؟'
                  : 'Reset All Progress?'
                : lang === 'fa'
                ? 'شروع با دیتابیس خالی؟'
                : 'Start With Empty Database?'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-300 leading-relaxed">
              {confirmAction === 'reset'
                ? lang === 'fa'
                  ? 'تمامی سوابق مرور و امتیازها پاک می‌شوند و لغات پیش‌فرض بازیابی می‌گردند.'
                  : 'This clears all review history and XP while restoring the default vocabulary.'
                : lang === 'fa'
                ? 'لغات نمونه حذف می‌شوند تا فهرست واژگان اختصاصی خودتان را بسازید.'
                : 'Removes sample words so you can build or import your own custom lexicon.'}
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="min-h-[40px] px-4 rounded-xl bg-slate-200 dark:bg-white/10 text-xs font-semibold"
              >
                {lang === 'fa' ? 'انصراف' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirmAction === 'reset') onResetProgress();
                  else onStartCleanDatabase();
                  setConfirmAction(null);
                }}
                className="min-h-[40px] px-4 rounded-xl bg-rose-500 text-white text-xs font-bold"
              >
                {lang === 'fa' ? 'تأیید' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
