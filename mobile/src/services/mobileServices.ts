import * as Speech from 'expo-speech';
import * as SecureStore from 'expo-secure-store';
import * as Notifications from 'expo-notifications';
import type { AccentPreference, InterfaceLanguage } from '../core/types';

let cachedUsVoiceId: string | undefined;

function isLocalNativeVoice(voice: Speech.Voice): boolean {
  const id = (voice.identifier ?? '').toLowerCase();
  const name = (voice.name ?? '').toLowerCase();
  return !id.includes('network') && !name.includes('network') && !id.includes('remote');
}

function normalizeNativeLang(lang: string | undefined): string {
  return (lang ?? '').trim().toLowerCase().replace(/_/g, '-');
}

export async function speakMobileWord(
  text: string,
  _accent: AccentPreference = 'us',
  rate = 1.0
): Promise<void> {
  const clean = text.trim();
  if (!clean) return;
  const safeRate = Math.min(1.4, Math.max(0.65, Number.isFinite(rate) ? rate : 1.0));

  const speakDefault = () => {
    try {
      Speech.speak(clean, {
        language: 'en-US',
        rate: safeRate,
        pitch: 1.0,
        volume: 1.0,
      });
    } catch {
      // ignore if TTS engine is unavailable
    }
  };

  try {
    try {
      const speaking = await Speech.isSpeakingAsync();
      if (speaking) {
        await Speech.stop();
        await new Promise((r) => setTimeout(r, 40));
      }
    } catch {
      // ignore stop errors on devices with idle TTS
    }

    if (!cachedUsVoiceId) {
      const voices = await Speech.getAvailableVoicesAsync().catch(() => []);
      const localVoices = voices.filter(isLocalNativeVoice);
      const localUs = localVoices.filter((v) => {
        const l = normalizeNativeLang(v.language);
        return l === 'en-us' || l.startsWith('en-us-');
      });
      const localEn = localVoices.filter((v) => {
        const l = normalizeNativeLang(v.language);
        return (l === 'en' || l.startsWith('en-')) && l !== 'en-gb' && !l.startsWith('en-gb-');
      });
      const picked =
        localUs.find((v) => v.quality === 'Enhanced') ??
        localUs[0] ??
        localEn[0];
      cachedUsVoiceId = picked?.identifier;
    }

    const chosenVoice = cachedUsVoiceId;
    Speech.speak(clean, {
      language: 'en-US',
      ...(chosenVoice ? { voice: chosenVoice } : {}),
      rate: safeRate,
      pitch: 1.0,
      volume: 1.0,
      onError: () => {
        if (chosenVoice) {
          cachedUsVoiceId = undefined;
          speakDefault();
        }
      },
    });
  } catch {
    speakDefault();
  }
}

export async function saveSecureValue(key: string, value: string): Promise<void> {
  await SecureStore.setItemAsync(key, value);
}

export async function getSecureValue(key: string): Promise<string | null> {
  return SecureStore.getItemAsync(key);
}

export async function configureDailyStudyReminder(
  enabled: boolean,
  timeHHMM: string,
  lang: InterfaceLanguage
): Promise<{ granted: boolean }> {
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!enabled) return { granted: true };

  const perms = await Notifications.getPermissionsAsync();
  let status = perms.status;
  if (status !== 'granted') {
    const req = await Notifications.requestPermissionsAsync();
    status = req.status;
  }
  if (status !== 'granted') {
    return { granted: false };
  }

  const [hourStr, minStr] = timeHHMM.split(':');
  const hour = Math.min(23, Math.max(0, Number(hourStr) || 9));
  const minute = Math.min(59, Math.max(0, Number(minStr) || 0));

  await Notifications.scheduleNotificationAsync({
    content: {
      title: lang === 'fa' ? 'یادآور مطالعه لومینالکس' : 'LuminaLex Daily Study',
      body:
        lang === 'fa'
          ? 'کارت‌های مرور هوشمند امروز آماده هستند!'
          : 'Your daily flashcards and spaced reviews are ready.',
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
    },
  });

  return { granted: true };
}

export async function askMobileAiAssistant(params: {
  word: string;
  persianMeaning: string;
  cefrLevel: string;
  task: string;
  question?: string;
  interfaceLanguage: InterfaceLanguage;
}): Promise<string> {
  const baseUrl = process.env.EXPO_PUBLIC_AI_BACKEND_URL;
  if (!baseUrl) {
    throw new Error(
      params.interfaceLanguage === 'fa'
        ? 'نشانی سرور هوش مصنوعی تنظیم نشده است. یادگیری آفلاین بدون اختلال کار می‌کند.'
        : 'AI backend URL is not configured. Offline vocabulary features remain fully functional.'
    );
  }

  const resp = await fetch(`${baseUrl.replace(/\/$/, '')}/api/ai/explain`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.message || 'AI request failed');
  }
  return data.answer as string;
}
