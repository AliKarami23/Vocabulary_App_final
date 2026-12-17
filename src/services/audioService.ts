import type { AccentPreference, InterfaceLanguage } from '../core/types';

export interface PronunciationStatus {
  supported: boolean;
  usedFallbackVoice: boolean;
  engine: 'speech-synthesis' | 'offline-mespeak' | 'unavailable';
  message?: string;
}

type OfflineTtsEngine = {
  synthAmericanWav: (text: string, speedWpm?: number) => number[] | Uint8Array | null;
};

let activeUtterance: SpeechSynthesisUtterance | null = null;
let cachedVoices: SpeechSynthesisVoice[] = [];
let voicesListenerAttached = false;
let activeTimer: ReturnType<typeof setTimeout> | null = null;
let watchdogTimer: ReturnType<typeof setTimeout> | null = null;
let activeAudioEl: HTMLAudioElement | null = null;
let activeBlobUrl: string | null = null;
let meSpeakReadyPromise: Promise<OfflineTtsEngine | null> | null = null;
let speechPlaybackSeq = 0;

function attachVoicesListener(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || voicesListenerAttached) return;
  voicesListenerAttached = true;
  const refresh = () => {
    try {
      cachedVoices = window.speechSynthesis.getVoices();
    } catch {
      cachedVoices = [];
    }
  };
  refresh();
  window.speechSynthesis.addEventListener?.('voiceschanged', refresh);
}

function getAmericanEnglishVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  attachVoicesListener();
  const voices = window.speechSynthesis.getVoices();
  if (voices.length > 0) cachedVoices = voices;
  const list = cachedVoices;
  if (list.length === 0) return null;

  const isUs = (v: SpeechSynthesisVoice) => {
    const l = v.lang.toLowerCase();
    return l === 'en-us' || l === 'en_us' || l.startsWith('en-us');
  };

  // Prefer natural/local US voices over generic/robotic ones
  const usVoices = list.filter(isUs);
  if (usVoices.length > 0) {
    return (
      usVoices.find((v) => /natural|neural|google us|samantha|aria|jenny|guy|allison/i.test(v.name)) ||
      usVoices.find((v) => v.localService) ||
      usVoices[0]
    );
  }

  // Only accept non-GB English voices if no US voice exists
  const enVoices = list.filter(
    (v) => v.lang.toLowerCase().startsWith('en') && !v.lang.toLowerCase().includes('gb')
  );
  return enVoices[0] ?? null;
}

async function ensureOfflineMeSpeak(): Promise<OfflineTtsEngine | null> {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as { __luminaOfflineTts?: OfflineTtsEngine };
  if (win.__luminaOfflineTts) return win.__luminaOfflineTts;
  if (!meSpeakReadyPromise) {
    meSpeakReadyPromise = new Promise<OfflineTtsEngine | null>((resolve) => {
      if (win.__luminaOfflineTts) {
        resolve(win.__luminaOfflineTts);
        return;
      }
      const existing = document.querySelector<HTMLScriptElement>('script[data-lumina-tts="en-us"]');
      if (existing) {
        existing.addEventListener('load', () => resolve(win.__luminaOfflineTts ?? null), { once: true });
        existing.addEventListener('error', () => resolve(null), { once: true });
        return;
      }
      const script = document.createElement('script');
      script.src = `${import.meta.env.BASE_URL}offline-tts/mespeak-en-us.js`;
      script.async = true;
      script.dataset.luminaTts = 'en-us';
      script.onload = () => resolve(win.__luminaOfflineTts ?? null);
      script.onerror = () => resolve(null);
      document.head.appendChild(script);
    });
  }
  return meSpeakReadyPromise;
}

function stopOfflineAudio(): void {
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudioEl = null;
  }
  if (activeBlobUrl) {
    try {
      URL.revokeObjectURL(activeBlobUrl);
    } catch {
      // ignore
    }
    activeBlobUrl = null;
  }
}

async function playWithOfflineMeSpeak(cleanText: string, rate: number): Promise<boolean> {
  const ms = await ensureOfflineMeSpeak();
  if (!ms) return false;
  try {
    const speedWpm = Math.round(160 * Math.min(1.4, Math.max(0.65, rate)));
    const raw = ms.synthAmericanWav(cleanText, speedWpm);

    if (!raw) {
      return false;
    }

    const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
    if (bytes.length < 44) return false;

    stopOfflineAudio();
    const copy = new Uint8Array(bytes.length);
    copy.set(bytes);
    const blob = new Blob([copy.buffer], { type: 'audio/wav' });
    const url = URL.createObjectURL(blob);
    activeBlobUrl = url;
    const audio = new Audio(url);
    activeAudioEl = audio;
    audio.onended = () => {
      if (activeBlobUrl === url) {
        URL.revokeObjectURL(url);
        activeBlobUrl = null;
      }
      if (activeAudioEl === audio) {
        activeAudioEl = null;
      }
    };
    await audio.play().catch(() => {
      // Fallback to Web Audio API decode if <audio> play is blocked
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      ctx.decodeAudioData(
        copy.buffer.slice(0),
        (buffer) => {
          const src = ctx.createBufferSource();
          src.buffer = buffer;
          src.connect(ctx.destination);
          src.onended = () => {
            ctx.close().catch(() => {});
          };
          src.start(0);
        },
        () => {
          ctx.close().catch(() => {});
        }
      );
    });
    return true;
  } catch {
    return false;
  }
}

export function preloadOfflinePronunciation(): void {
  if (typeof window === 'undefined') return;
  attachVoicesListener();
  void ensureOfflineMeSpeak();
}

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    (('speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined') ||
      typeof Audio !== 'undefined')
  );
}

/**
 * Pronounces an English word or phrase strictly in American English (en-US).
 * Automatically handles Chrome/Android WebView speechSynthesis quirks and falls
 * back seamlessly to bundled offline meSpeak WAV synthesis when OS voices are missing.
 */
export function speakEnglishWord(
  text: string,
  _accent: AccentPreference = 'us',
  rate = 1.0,
  lang: InterfaceLanguage = 'fa'
): PronunciationStatus {
  const cleanText = text.trim();
  if (!cleanText || typeof window === 'undefined') {
    return { supported: false, usedFallbackVoice: false, engine: 'unavailable' };
  }

  speechPlaybackSeq += 1;
  const currentSeq = speechPlaybackSeq;

  if (activeTimer) {
    clearTimeout(activeTimer);
    activeTimer = null;
  }
  if (watchdogTimer) {
    clearTimeout(watchdogTimer);
    watchdogTimer = null;
  }
  stopOfflineAudio();

  const hasNativeSpeech =
    'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  const usVoice = hasNativeSpeech ? getAmericanEnglishVoice() : null;

  // If no OS en-US voice is available (e.g. headless browser or stripped Android WebView),
  // use bundled 100% offline American English meSpeak directly without waiting.
  if (!hasNativeSpeech || !usVoice) {
    void playWithOfflineMeSpeak(cleanText, rate);
    return {
      supported: true,
      usedFallbackVoice: true,
      engine: 'offline-mespeak',
    };
  }

  try {
    const synth = window.speechSynthesis;
    const needsCancelDelay = synth.speaking || synth.pending;
    if (needsCancelDelay) {
      synth.cancel();
    }
    if (synth.paused) {
      synth.resume();
    }

    const startSpeech = () => {
      if (currentSeq !== speechPlaybackSeq) return;
      try {
        const utterance = new SpeechSynthesisUtterance(cleanText);
        activeUtterance = utterance;
        utterance.lang = 'en-US';
        utterance.voice = usVoice;
        utterance.rate = Math.min(1.4, Math.max(0.65, rate));
        utterance.pitch = 1.0;

        let started = false;
        utterance.onstart = () => {
          started = true;
          if (watchdogTimer) {
            clearTimeout(watchdogTimer);
            watchdogTimer = null;
          }
        };
        utterance.onend = () => {
          if (activeUtterance === utterance) activeUtterance = null;
          if (watchdogTimer) {
            clearTimeout(watchdogTimer);
            watchdogTimer = null;
          }
        };
        utterance.onerror = () => {
          if (activeUtterance === utterance) activeUtterance = null;
          if (watchdogTimer) {
            clearTimeout(watchdogTimer);
            watchdogTimer = null;
          }
          if (!started && currentSeq === speechPlaybackSeq) {
            void playWithOfflineMeSpeak(cleanText, rate);
          }
        };

        if (synth.paused) {
          synth.resume();
        }
        synth.speak(utterance);

        // Watchdog: if Chrome/Android WebView silently drops speechSynthesis, play offline meSpeak
        watchdogTimer = setTimeout(() => {
          if (!started && currentSeq === speechPlaybackSeq) {
            try {
              synth.cancel();
            } catch {
              // ignore
            }
            void playWithOfflineMeSpeak(cleanText, rate);
          }
        }, 400);
      } catch {
        void playWithOfflineMeSpeak(cleanText, rate);
      }
    };

    if (needsCancelDelay) {
      activeTimer = setTimeout(startSpeech, 45);
    } else {
      startSpeech();
    }

    return {
      supported: true,
      usedFallbackVoice: false,
      engine: 'speech-synthesis',
    };
  } catch {
    void playWithOfflineMeSpeak(cleanText, rate);
    return {
      supported: true,
      usedFallbackVoice: true,
      engine: 'offline-mespeak',
      message:
        lang === 'fa'
          ? 'تلفظ با موتور آفلاین آمریکایی پخش شد.'
          : 'Played using built-in offline American English engine.',
    };
  }
}

export function playFeedbackTone(kind: 'success' | 'error' | 'flip', enabled: boolean): void {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    const now = ctx.currentTime;
    if (kind === 'success') {
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.12);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.start(now);
      osc.stop(now + 0.16);
    } else if (kind === 'flip') {
      osc.frequency.setValueAtTime(320, now);
      gain.gain.setValueAtTime(0.03, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.start(now);
      osc.stop(now + 0.07);
    } else {
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.14);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.start(now);
      osc.stop(now + 0.16);
    }
    setTimeout(() => ctx.close().catch(() => {}), 250);
  } catch {
    // Ignore audio context autoplay restrictions
  }
}
